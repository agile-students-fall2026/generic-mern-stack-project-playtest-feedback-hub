import { expect } from 'chai'
import request from 'supertest'
import { randomUUID } from 'node:crypto'
import app from '../app.js'
import User from '../models/User.js'

function newEmail() {
  return `${randomUUID()}@example.com`
}

async function signIn(email, password) {
  const browser = request.agent(app)
  await browser.post('/api/auth/login').send({ email, password }).expect(200)
  return browser
}

describe('Accounts in MongoDB', () => {
  before(async () => {
    await User.init()
  })

  it('saves new accounts to the database', async () => {
    const email = newEmail()
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: email.toUpperCase(), password: 'demo-password-123' })
      .expect(201)

    const saved = await User.findOne({ email })
    expect(saved).to.exist
    expect(res.body.user).to.deep.equal({ id: saved.id, email, profileImage: '', displayName: '' })
    expect(saved.passwordHash).to.not.equal('demo-password-123')
    expect(await saved.checkPassword('demo-password-123')).to.equal(true)
  })

  it('can sign in with an account that is already in the database', async () => {
    const email = newEmail()
    const user = new User({ email })
    await user.setPassword('stored-password-1')
    await user.save()

    const browser = await signIn(email, 'stored-password-1')
    const me = await browser.get('/api/auth/me').expect(200)
    expect(me.body.user).to.deep.equal({ id: user.id, email, profileImage: '', displayName: '' })
  })

  it('trims the display name and keeps it across sign-ins', async () => {
    const email = newEmail()
    const password = 'demo-password-123'
    await request(app).post('/api/auth/register').send({ email, password }).expect(201)
    const browser = await signIn(email, password)
    const updated = await browser.put('/api/auth/display-name')
      .send({ displayName: '  Arcade Tester  ' }).expect(200)
    expect(updated.body.user.displayName).to.equal('Arcade Tester')

    const nextSession = await signIn(email, password)
    const me = await nextSession.get('/api/auth/me').expect(200)
    expect(me.body.user.displayName).to.equal('Arcade Tester')
  })

  it('requires sign-in to update a display name', async () => {
    await request(app).put('/api/auth/display-name').send({ displayName: 'Player' }).expect(401)
  })

  it('keeps the saved name when a new name is blank or exceeds 30 characters', async () => {
    const email = newEmail()
    const password = 'demo-password-123'
    await request(app).post('/api/auth/register').send({ email, password }).expect(201)
    const browser = await signIn(email, password)
    const displayName = 'a'.repeat(30)
    await browser.put('/api/auth/display-name').send({ displayName }).expect(200)
    await browser.put('/api/auth/display-name').send({ displayName: '   ' }).expect(400)
    await browser.put('/api/auth/display-name').send({ displayName: displayName + 'b' }).expect(400)

    const me = await browser.get('/api/auth/me').expect(200)
    expect(me.body.user.displayName).to.equal(displayName)
  })

  it('rejects the wrong password for a saved account', async () => {
    const email = newEmail()
    const user = new User({ email })
    await user.setPassword('stored-password-1')
    await user.save()

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'wrong-password-1' })
      .expect(401)
    expect(res.body.error).to.equal('Incorrect email or password.')
  })

  it('only keeps one account per email', async () => {
    const email = newEmail()
    await request(app).post('/api/auth/register').send({ email, password: 'demo-password-123' }).expect(201)
    await request(app).post('/api/auth/register').send({ email, password: 'other-password-1' }).expect(409)
    expect(await User.countDocuments({ email })).to.equal(1)
  })

  it('saves the new password when it is changed', async () => {
    const email = newEmail()
    await request(app).post('/api/auth/register').send({ email, password: 'old-password-1' }).expect(201)
    const browser = await signIn(email, 'old-password-1')

    await browser.post('/api/auth/change-password').send({ password: 'new-password-2' }).expect(200)

    const saved = await User.findOne({ email })
    expect(await saved.checkPassword('new-password-2')).to.equal(true)
    expect(await saved.checkPassword('old-password-1')).to.equal(false)
  })

  it('saves the new password after a reset', async () => {
    const email = newEmail()
    await request(app).post('/api/auth/register').send({ email, password: 'old-password-1' }).expect(201)

    const forgot = await request(app).post('/api/auth/forgot-password').send({ email }).expect(200)
    const token = new URL(forgot.body.resetUrl).searchParams.get('token')
    await request(app).post('/api/auth/reset-password').send({ token, password: 'reset-password-3' }).expect(200)

    const saved = await User.findOne({ email })
    expect(await saved.checkPassword('reset-password-3')).to.equal(true)
    await signIn(email, 'reset-password-3')
  })

  it('cannot change the password of a deleted account', async () => {
    const email = newEmail()
    await request(app).post('/api/auth/register').send({ email, password: 'demo-password-123' }).expect(201)
    const browser = await signIn(email, 'demo-password-123')

    await User.deleteOne({ email })

    await browser.post('/api/auth/change-password').send({ password: 'new-password-2' }).expect(401)
  })

  it('does not send a reset link for a deleted account', async () => {
    const email = newEmail()
    await request(app).post('/api/auth/register').send({ email, password: 'demo-password-123' }).expect(201)
    await User.deleteOne({ email })

    const res = await request(app).post('/api/auth/forgot-password').send({ email }).expect(200)
    expect(res.body.resetUrl).to.equal(undefined)
  })
})
