import { expect } from 'chai'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import app from '../app.js'
import PasswordReset from '../models/PasswordReset.js'

describe('Public deployment password recovery', () => {
  const previous = process.env.NODE_ENV

  afterEach(() => {
    process.env.NODE_ENV = previous
  })

  for (const mode of ['production', undefined]) {
    it(`blocks demo links and token redemption in ${mode ?? 'an unset environment'}`, async () => {
      const email = `${randomUUID()}@example.com`
      await request(app).post('/api/auth/register').send({ email, password: 'original-password' }).expect(201)
      const demo = await request(app).post('/api/auth/forgot-password').send({ email }).expect(200)
      const token = new URL(demo.body.resetUrl).searchParams.get('token')
      const count = await PasswordReset.countDocuments()
      if (mode) process.env.NODE_ENV = mode
      else delete process.env.NODE_ENV

      for (const address of [email, 'unknown@example.com']) {
        const response = await request(app).post('/api/auth/forgot-password').send({ email: address }).expect(404)
        expect(response.body).to.deep.equal({ error: 'Password recovery is unavailable.' })
      }
      await request(app).post('/api/auth/reset-password').send({ token, password: 'replacement' }).expect(404)
      expect(await PasswordReset.countDocuments()).to.equal(count)
      await request(app).post('/api/auth/login').send({ email, password: 'original-password' }).expect(200)
    })
  }
})
