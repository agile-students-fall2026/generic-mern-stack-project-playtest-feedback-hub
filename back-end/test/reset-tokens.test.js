import { expect } from 'chai'
import request from 'supertest'
import { createHash, randomUUID } from 'node:crypto'
import app from '../app.js'
import User from '../models/User.js'
import PasswordReset from '../models/PasswordReset.js'

async function makeUser() {
  const user = new User({ email: `${randomUUID()}@example.com` })
  await user.setPassword('old-password-1')
  return user.save()
}

async function askForReset(email) {
  const res = await request(app).post('/api/auth/forgot-password').send({ email }).expect(200)
  return new URL(res.body.resetUrl).searchParams.get('token')
}

function resetPassword(token, password = 'new-password-2') {
  return request(app).post('/api/auth/reset-password').send({ token, password })
}

describe('Reset tokens in MongoDB', () => {
  before(async () => {
    await PasswordReset.init()
  })

  it('saves a hash of the token, not the token', async () => {
    const user = await makeUser()
    const token = await askForReset(user.email)

    const saved = await PasswordReset.findOne({ user: user._id })
    expect(saved.tokenHash).to.equal(createHash('sha256').update(token).digest('hex'))
    expect(JSON.stringify(saved)).to.not.include(token)
  })

  it('expires the link after 15 minutes', async () => {
    const user = await makeUser()
    const before = Date.now()
    await askForReset(user.email)

    const saved = await PasswordReset.findOne({ user: user._id })
    const minutes = (saved.expiresAt.getTime() - before) / 60000
    expect(minutes).to.be.closeTo(15, 0.1)
  })

  it('only keeps the newest link for an account', async () => {
    const user = await makeUser()
    const oldToken = await askForReset(user.email)
    const newToken = await askForReset(user.email)

    expect(await PasswordReset.countDocuments({ user: user._id })).to.equal(1)
    await resetPassword(oldToken).expect(400)
    await resetPassword(newToken).expect(200)
  })

  it('does not save anything for an unknown email', async () => {
    const count = await PasswordReset.countDocuments()
    await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: `${randomUUID()}@example.com` })
      .expect(200)
    expect(await PasswordReset.countDocuments()).to.equal(count)
  })

  it('deletes the token once it is used', async () => {
    const user = await makeUser()
    const token = await askForReset(user.email)
    await resetPassword(token).expect(200)
    expect(await PasswordReset.countDocuments({ user: user._id })).to.equal(0)
  })

  it('only lets a link be used once even if sent twice at the same time', async () => {
    const user = await makeUser()
    const token = await askForReset(user.email)

    const results = await Promise.all([
      resetPassword(token, 'first-password-1'),
      resetPassword(token, 'second-password-2'),
    ])
    expect(results.map(res => res.status).sort()).to.deep.equal([200, 400])
  })

  it('rejects and deletes an expired token', async () => {
    const user = await makeUser()
    const token = await askForReset(user.email)
    await PasswordReset.updateOne({ user: user._id }, { expiresAt: new Date(Date.now() - 1000) })

    const res = await resetPassword(token).expect(400)
    expect(res.body.error).to.equal('This password reset link is invalid or expired.')
    expect(await PasswordReset.countDocuments({ user: user._id })).to.equal(0)

    const saved = await User.findById(user._id)
    expect(await saved.checkPassword('old-password-1')).to.equal(true)
  })

  it('rejects a link for an account that was deleted', async () => {
    const user = await makeUser()
    const token = await askForReset(user.email)
    await User.deleteOne({ _id: user._id })

    await resetPassword(token).expect(400)
  })

  it('has a TTL index so mongo cleans up old links', async () => {
    const indexes = await PasswordReset.collection.indexes()
    const ttl = indexes.find(index => index.key.expiresAt === 1)
    expect(ttl.expireAfterSeconds).to.equal(0)
  })

  it('needs a user, token hash and expiry date', async () => {
    let error
    try {
      await PasswordReset.create({})
    } catch (err) {
      error = err
    }
    expect(Object.keys(error.errors).sort()).to.deep.equal(['expiresAt', 'tokenHash', 'user'])
  })
})
