import { expect } from 'chai'
import request from 'supertest'
import jwt from 'jsonwebtoken'
import { randomUUID } from 'node:crypto'
import app from '../app.js'

async function registerAndSignIn() {
  const credentials = { email: `${randomUUID()}@example.com`, password: 'demo-password-123' }
  await request(app).post('/api/auth/register').send(credentials).expect(201)
  const browser = request.agent(app)
  const res = await browser.post('/api/auth/login').send(credentials).expect(200)
  const token = res.headers['set-cookie'][0].split(';')[0].split('=')[1]
  return { credentials, browser, token, user: res.body.user }
}

function getMe(token) {
  return request(app).get('/api/auth/me').set('Cookie', `pfh_session=${token}`)
}

describe('JWT sign in', () => {
  it('puts a signed JWT with the user id in the cookie', async () => {
    const { token, user, credentials } = await registerAndSignIn()
    const payload = jwt.verify(token, process.env.JWT_SECRET)
    expect(payload.sub).to.equal(user.id)
    expect(payload.exp - payload.iat).to.equal(24 * 60 * 60)
    expect(JSON.stringify(payload)).to.not.include(credentials.password)
  })

  it('rejects fake, unsigned and expired tokens', async () => {
    const { user } = await registerAndSignIn()
    const expired = Math.floor(Date.now() / 1000) - 10
    await getMe(jwt.sign({ version: 0 }, 'not-our-secret', { subject: user.id })).expect(401)
    await getMe(jwt.sign({ version: 0 }, null, { algorithm: 'none', subject: user.id })).expect(401)
    await getMe(jwt.sign({ version: 0, exp: expired }, process.env.JWT_SECRET, { subject: user.id })).expect(401)
    await getMe('not-a-jwt').expect(401)
  })

  it('signs out other browsers when the password changes', async () => {
    const { browser, token } = await registerAndSignIn()
    await browser.post('/api/auth/change-password').send({ password: 'new-password-456' }).expect(200)
    await getMe(token).expect(401)
    await browser.get('/api/auth/me').expect(200)
  })

  it('signs out every browser after a password reset', async () => {
    const { credentials, browser } = await registerAndSignIn()
    const forgot = await request(app).post('/api/auth/forgot-password').send({ email: credentials.email })
    const resetToken = new URL(forgot.body.resetUrl).searchParams.get('token')
    await request(app).post('/api/auth/reset-password').send({ token: resetToken, password: 'reset-password-789' }).expect(200)
    await browser.get('/api/auth/me').expect(401)
  })

  it('clears the cookie when signing out', async () => {
    const { browser } = await registerAndSignIn()
    const res = await browser.post('/api/auth/logout').send({}).expect(204)
    expect(res.headers['set-cookie'][0]).to.match(/^pfh_session=;/)
    await browser.get('/api/auth/me').expect(401)
  })
})
