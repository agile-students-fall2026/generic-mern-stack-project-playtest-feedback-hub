import { expect } from 'chai'
import request from 'supertest'
import { randomUUID } from 'node:crypto'
import app from '../app.js'

async function signIn() {
  const credentials = { email: `summary-${randomUUID()}@example.com`, password: 'test-password' }
  const agent = request.agent(app)
  await agent.post('/api/auth/register').send(credentials).expect(201)
  await agent.post('/api/auth/login').send(credentials).expect(200)
  return agent
}

async function makeProject(owner) {
  const res = await owner.post('/api/projects').send({ name: 'Summary Game', developer: 'Dev' }).expect(201)
  return res.body.id
}

async function sendFeedback(sender, projectId, text = 'Something felt off.') {
  const res = await sender.post(`/api/projects/${projectId}/feedback`)
    .send({ category: 'gameplay', feedback: text, anonymous: false, imageUrls: [] })
    .expect(201)
  return res.body.id
}

describe('Project feedback summary', () => {
  let owner
  let playtester

  before(async () => {
    owner = await signIn()
    playtester = await signIn()
  })

  it('starts at zero for a new project', async () => {
    const id = await makeProject(owner)
    const res = await owner.get(`/api/projects/${id}`).expect(200)
    expect(res.body.feedbackSummary).to.deep.equal({
      total: 0,
      lastSubmitted: null,
      Complete: 0,
      Incomplete: 0,
      WIP: 0,
      Resolved: 0,
      Assigned: 0,
    })
  })

  it('counts new feedback as not started', async () => {
    const id = await makeProject(owner)
    await sendFeedback(playtester, id)
    await sendFeedback(request(app), id, 'Sent without an account.')
    const res = await owner.get(`/api/projects/${id}`).expect(200)
    expect(res.body.feedbackSummary.total).to.equal(2)
    expect(res.body.feedbackSummary.Incomplete).to.equal(2)
    expect(res.body.feedbackSummary.lastSubmitted).to.be.a('string')
  })

  it('updates the counts when the owner changes a status', async () => {
    const id = await makeProject(owner)
    const first = await sendFeedback(playtester, id)
    const second = await sendFeedback(playtester, id)
    await sendFeedback(playtester, id)
    await owner.patch(`/api/feedback/${first}`).send({ status: 'WIP' }).expect(200)
    await owner.patch(`/api/feedback/${second}`).send({ status: 'Resolved' }).expect(200)

    const { feedbackSummary } = (await owner.get(`/api/projects/${id}`).expect(200)).body
    expect(feedbackSummary.total).to.equal(3)
    expect(feedbackSummary.Incomplete).to.equal(1)
    expect(feedbackSummary.WIP).to.equal(1)
    expect(feedbackSummary.Resolved).to.equal(1)
    expect(feedbackSummary.Assigned).to.equal(0)
  })

  it('only counts feedback for this project', async () => {
    const id = await makeProject(owner)
    const otherId = await makeProject(owner)
    await sendFeedback(playtester, id)
    await sendFeedback(playtester, otherId)
    await sendFeedback(playtester, otherId)
    const res = await owner.get(`/api/projects/${id}`).expect(200)
    expect(res.body.feedbackSummary.total).to.equal(1)
  })

  it('is never sent to playtesters', async () => {
    const id = await makeProject(owner)
    await sendFeedback(playtester, id)
    const res = await playtester.get(`/api/projects/${id}`).expect(200)
    expect(res.body).to.not.have.property('feedbackSummary')
  })

  it('is never sent when nobody is signed in', async () => {
    const id = await makeProject(owner)
    await sendFeedback(playtester, id)
    const res = await request(app).get(`/api/projects/${id}`).expect(200)
    expect(res.body).to.not.have.property('feedbackSummary')
  })

  it('does not let a playtester change a status', async () => {
    const id = await makeProject(owner)
    const feedbackId = await sendFeedback(playtester, id)
    await playtester.patch(`/api/feedback/${feedbackId}`).send({ status: 'Resolved' }).expect(404)
    const { feedbackSummary } = (await owner.get(`/api/projects/${id}`).expect(200)).body
    expect(feedbackSummary.Resolved).to.equal(0)
  })
})
