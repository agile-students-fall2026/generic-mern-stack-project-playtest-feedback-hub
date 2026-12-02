import { expect } from 'chai'
import request from 'supertest'
import app from '../app.js'

describe('GET /api/health', () => {
  it('responds with status ok', async () => {
    const res = await request(app).get('/api/health')
    expect(res.status).to.equal(200)
    expect(res.body.status).to.equal('ok')
  })

  it('shows the database is connected', async () => {
    const res = await request(app).get('/api/health')
    expect(res.body.database).to.equal('connected')
  })
})
