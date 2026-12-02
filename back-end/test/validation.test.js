import { expect } from 'chai'
import request from 'supertest'
import app from '../app.js'

describe('Auth input checks', () => {
  it('rejects arrays and objects instead of strings', async () => {
    const cases = [
      ['/api/auth/register', { email: ['a@example.com'], password: 'demo-password-123' }],
      ['/api/auth/login', { email: { $ne: null }, password: 'demo-password-123' }],
      ['/api/auth/login', { email: 'a@example.com', password: ['demo-password-123'] }],
      ['/api/auth/forgot-password', { email: { $gt: '' } }],
      ['/api/auth/reset-password', { token: { $ne: null }, password: 'demo-password-123' }],
    ]
    for (const [url, body] of cases) {
      const res = await request(app).post(url).send(body).expect(400)
      expect(res.body.error).to.be.a('string')
    }
  })
})
