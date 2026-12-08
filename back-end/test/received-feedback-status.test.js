import { expect } from 'chai'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import app from '../app.js'
import Feedback from '../models/Feedback.js'
import Project from '../models/Project.js'

async function signedIn() {
  const credentials = { email: `${randomUUID()}@example.com`, password: 'test-password' }
  const agent = request.agent(app)
  await agent.post('/api/auth/register').send(credentials).expect(201)
  await agent.post('/api/auth/login').send(credentials).expect(200)
  return { agent, credentials }
}

describe('Persisted received feedback details and status', () => {
  let owner, tester, credentials, projectId, feedbackId
  before(async () => {
    ({ agent: owner, credentials } = await signedIn())
    tester = (await signedIn()).agent
    const project = await owner.post('/api/projects').send({ name: 'Status Game', developer: 'Owner' }).expect(201)
    projectId = project.body.id
    const sent = await tester.post(`/api/projects/${projectId}/feedback`)
      .send({ category: 'bugs', feedback: 'Please fix this', anonymous: true }).expect(201)
    feedbackId = sent.body.id
  })

  it('lets only the project owner read stored feedback without revealing anonymous identity', async () => {
    const detail = await owner.get(`/api/feedback/${feedbackId}`).expect(200)
    expect(detail.body).to.include({ id: feedbackId, text: 'Please fix this', author: 'Anonymous' })
    for (const key of ['submitterId', '_id', '__v', 'createdAt', 'updatedAt']) expect(detail.body).not.to.have.property(key)
    await tester.get(`/api/feedback/${feedbackId}`).expect(404)
    await request(app).get(`/api/feedback/${feedbackId}`).expect(401)
  })

  it('persists each supported status and returns it to a new signed-in session', async () => {
    for (const status of ['Complete', 'Incomplete', 'WIP', 'Assigned', 'Resolved']) {
      const updated = await owner.patch(`/api/feedback/${feedbackId}`).send({ status }).expect(200)
      expect(updated.body.status).to.equal(status)
      expect((await Feedback.findOne({ id: feedbackId })).status).to.equal(status)
    }
    const fresh = request.agent(app)
    await fresh.post('/api/auth/login').send(credentials).expect(200)
    expect((await fresh.get(`/api/feedback/${feedbackId}`).expect(200)).body.status).to.equal('Resolved')
  })

  it('rejects unauthenticated and other-account updates without changing stored status', async () => {
    await request(app).patch(`/api/feedback/${feedbackId}`).send({ status: 'Complete' }).expect(401)
    await tester.patch(`/api/feedback/${feedbackId}`).send({ status: 'Complete', ownerId: credentials.email }).expect(404)
    expect((await Feedback.findOne({ id: feedbackId })).status).to.equal('Resolved')
  })

  it('rejects invalid statuses and ignores changes to other feedback fields', async () => {
    for (const status of ['Done', null, { $ne: '' }]) {
      await owner.patch(`/api/feedback/${feedbackId}`).send({ status }).expect(400)
    }
    await owner.patch(`/api/feedback/${feedbackId}`).send({ status: 'Resolved', text: 'Rewritten', projectId: 'forged' }).expect(200)
    expect(await Feedback.findOne({ id: feedbackId }).lean()).to.include({ text: 'Please fix this', projectId })
  })

  it('returns 404 for missing feedback and feedback belonging to a deleted project', async () => {
    await owner.get('/api/feedback/no-such-feedback').expect(404)
    await owner.patch('/api/feedback/no-such-feedback').send({ status: 'Resolved' }).expect(404)
    await Project.deleteOne({ _id: projectId })
    await owner.get(`/api/feedback/${feedbackId}`).expect(404)
    await owner.patch(`/api/feedback/${feedbackId}`).send({ status: 'Complete' }).expect(404)
  })
})
