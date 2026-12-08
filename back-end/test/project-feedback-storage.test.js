import { expect } from 'chai'
import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import request from 'supertest'
import app from '../app.js'
import Feedback from '../models/Feedback.js'

async function signedIn() {
  const credentials = { email: `${randomUUID()}@example.com`, password: 'test-password' }
  const agent = request.agent(app)
  await agent.post('/api/auth/register').send(credentials).expect(201)
  await agent.post('/api/auth/login').send(credentials).expect(200)
  return { agent, credentials }
}
const submission = { category: 'bugs', feedback: 'A reproducible issue', anonymous: true }

describe('Persisted project feedback list', () => {
  let owner, tester, credentials, projectId, emptyId
  before(async () => {
    ({ agent: owner, credentials } = await signedIn())
    tester = (await signedIn()).agent
    const project = await owner.post('/api/projects').send({ name: 'Storage Game', developer: 'Owner' }).expect(201)
    projectId = project.body.id
    const empty = await owner.post('/api/projects').send({ name: 'Empty Game', developer: 'Owner' }).expect(201)
    emptyId = empty.body.id
  })

  it('stores another user’s submission and reads it in a fresh owner session', async () => {
    const sent = await tester.post(`/api/projects/${projectId}/feedback`)
      .send({ ...submission, submitterId: 'spoofed' }).expect(201)
    const saved = await Feedback.findOne({ id: sent.body.id }).lean()
    expect(saved.projectId).to.equal(projectId)
    expect(saved.submitterId.toString()).not.to.equal('spoofed')
    const freshOwner = request.agent(app)
    await freshOwner.post('/api/auth/login').send(credentials).expect(200)
    const received = await freshOwner.get(`/api/projects/${projectId}/feedback`).expect(200)
    expect(received.body.map(item => item.id)).to.include(sent.body.id)
    expect(received.headers['cache-control']).to.equal('no-store')
    const item = received.body.find(item => item.id === sent.body.id)
    expect(item).to.include({ author: 'Anonymous', text: submission.feedback })
    for (const key of ['submitterId', '_id', '__v', 'createdAt', 'updatedAt']) expect(item).not.to.have.property(key)
  })

  it('includes guest submissions and sorts by the actual submission time', async () => {
    const older = await request(app).post(`/api/projects/${projectId}/feedback`).send(submission).expect(201)
    const newer = await request(app).post(`/api/projects/${projectId}/feedback`).send(submission).expect(201)
    await Feedback.updateOne({ id: older.body.id }, { submittedAt: new Date('2026-01-01T01:00:00Z') })
    await Feedback.updateOne({ id: newer.body.id }, { submittedAt: new Date('2026-01-01T02:00:00Z') })
    const received = await owner.get(`/api/projects/${projectId}/feedback`).expect(200)
    const ids = received.body.map(item => item.id)
    expect(ids.indexOf(newer.body.id)).to.be.lessThan(ids.indexOf(older.body.id))
    expect((await Feedback.findOne({ id: newer.body.id })).submitterId).to.equal(null)
  })

  it('isolates projects and returns an empty list for a project without feedback', async () => {
    const received = await owner.get(`/api/projects/${emptyId}/feedback`).expect(200)
    expect(received.body).to.deep.equal([])
  })

  it('requires the project owner and handles missing or malformed project IDs', async () => {
    await request(app).get(`/api/projects/${projectId}/feedback`).expect(401)
    await tester.get(`/api/projects/${projectId}/feedback`).expect(404)
    for (const id of ['invalid', new mongoose.Types.ObjectId().toString()]) {
      await owner.get(`/api/projects/${id}/feedback`).expect(404)
      await tester.post(`/api/projects/${id}/feedback`).send(submission).expect(404)
    }
  })

  it('normalizes a valid uppercase project ID before storing the association', async () => {
    const sent = await tester.post(`/api/projects/${projectId.toUpperCase()}/feedback`).send(submission).expect(201)
    expect(sent.body.projectId).to.equal(projectId)
    const received = await owner.get(`/api/projects/${projectId}/feedback`).expect(200)
    expect(received.body.map(item => item.id)).to.include(sent.body.id)
  })
})
