import { expect } from 'chai'
import User from '../models/User.js'

async function makeUser(email, password = 'demo-password-123') {
  const user = new User({ email })
  await user.setPassword(password)
  return user.save()
}

async function getSaveError(user) {
  try {
    await user.save()
  } catch (err) {
    return err
  }
  return null
}

describe('User model', () => {
  before(async () => {
    await User.init()
  })

  afterEach(async () => {
    await User.deleteMany({})
  })

  it('saves the email trimmed and lowercase', async () => {
    const user = await makeUser('  Player@Example.COM ')
    expect(user.email).to.equal('player@example.com')
    const found = await User.findOne({ email: 'player@example.com' })
    expect(found.id).to.equal(user.id)
  })

  it('needs a valid email', async () => {
    for (const email of ['', 'not-an-email', 'a@b', `${'a'.repeat(250)}@example.com`]) {
      const user = new User({ email })
      await user.setPassword('demo-password-123')
      const error = await getSaveError(user)
      expect(error, `email ${JSON.stringify(email)}`).to.be.an('error')
      expect(error.errors.email).to.exist
    }
  })

  it('needs a password', async () => {
    const error = await getSaveError(new User({ email: 'nopassword@example.com' }))
    expect(error.errors.passwordHash).to.exist
    expect(error.errors.passwordSalt).to.exist
  })

  it('does not allow two accounts with the same email', async () => {
    await makeUser('same@example.com')
    let error
    try {
      await makeUser('SAME@example.com')
    } catch (err) {
      error = err
    }
    expect(error.code).to.equal(11000)
  })

  it('stores a hash instead of the password', async () => {
    const user = await makeUser('hash@example.com', 'secret-password-1')
    const saved = await User.findById(user.id).lean()
    expect(saved.passwordHash).to.match(/^[0-9a-f]{128}$/)
    expect(saved.passwordSalt).to.match(/^[0-9a-f]{32}$/)
    expect(JSON.stringify(saved)).to.not.include('secret-password-1')
  })

  it('uses a different salt for each account', async () => {
    const first = await makeUser('first@example.com', 'same-password-1')
    const second = await makeUser('second@example.com', 'same-password-1')
    expect(first.passwordSalt).to.not.equal(second.passwordSalt)
    expect(first.passwordHash).to.not.equal(second.passwordHash)
  })

  it('checks passwords', async () => {
    const user = await makeUser('check@example.com', 'right-password-1')
    expect(await user.checkPassword('right-password-1')).to.equal(true)
    expect(await user.checkPassword('wrong-password-1')).to.equal(false)
  })

  it('changes the password with setPassword', async () => {
    const user = await makeUser('change@example.com', 'old-password-1')
    await user.setPassword('new-password-2')
    await user.save()
    const found = await User.findById(user.id)
    expect(await found.checkPassword('new-password-2')).to.equal(true)
    expect(await found.checkPassword('old-password-1')).to.equal(false)
  })

  it('only exposes public account fields in JSON', async () => {
    const user = await makeUser('json@example.com')
    expect(user.toJSON()).to.deep.equal({
      id: user.id,
      email: 'json@example.com',
      profileImage: '',
      displayName: '',
    })
    expect(JSON.parse(JSON.stringify(user))).to.not.have.any.keys('passwordHash', 'passwordSalt', '_id', '__v')
  })

  it('records when the account was created', async () => {
    const user = await makeUser('dates@example.com')
    expect(user.createdAt).to.be.instanceOf(Date)
    expect(user.updatedAt).to.be.instanceOf(Date)
  })
})
