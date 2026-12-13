import { expect } from 'chai'
import request from 'supertest'
import { randomUUID } from 'node:crypto'
import app from '../app.js'

async function signIn() {
  const credentials = { email: `mine-${randomUUID()}@example.com`, password: 'test-password' }
  const agent = request.agent(app)
  await agent.post('/api/auth/register').send(credentials).expect(201)
  await agent.post('/api/auth/login').send(credentials).expect(200)
  return agent
}

async function makeProject(owner) {
  const res = await owner.post('/api/projects').send({ name: 'Mine Game', developer: 'Dev' }).expect(201)
  return res.body.id
}

async function sendFeedback(sender, projectId, text, anonymous = false) {
  const res = await sender.post(`/api/projects/${projectId}/feedback`)
    .send({ category: 'bugs', feedback: text, anonymous, imageUrls: [] })
    .expect(201)
  return res.body.id
}

describe('GET /api/projects/:projectId/feedback/mine', () => {
  let owner
  let playtester
  let otherPlaytester

  before(async () => {
    owner = await signIn()
    playtester = await signIn()
    otherPlaytester = await signIn()
  })

  it('requires an account', async () => {
    const id = await makeProject(owner)
    await request(app).get(`/api/projects/${id}/feedback/mine`).expect(401)
  })

  it('returns 404 for a project that does not exist', async () => {
    await playtester.get('/api/projects/64b7f0c2a1b2c3d4e5f60718/feedback/mine').expect(404)
    await playtester.get('/api/projects/not-real/feedback/mine').expect(404)
  })

  it('is empty before you send anything', async () => {
    const id = await makeProject(owner)
    const res = await playtester.get(`/api/projects/${id}/feedback/mine`).expect(200)
    expect(res.body).to.deep.equal([])
  })

  it('only shows your own feedback for this project', async () => {
    const id = await makeProject(owner)
    const otherProject = await makeProject(owner)
    await sendFeedback(playtester, id, 'Mine on this project')
    await sendFeedback(otherPlaytester, id, 'Someone else')
    await sendFeedback(playtester, otherProject, 'Mine on another project')
    await sendFeedback(request(app), id, 'Sent while signed out')

    const res = await playtester.get(`/api/projects/${id}/feedback/mine`).expect(200)
    expect(res.body.map((item) => item.text)).to.deep.equal(['Mine on this project'])
  })

  it('shows the newest feedback first', async () => {
    const id = await makeProject(owner)
    await sendFeedback(playtester, id, 'First')
    await sendFeedback(playtester, id, 'Second')
    const res = await playtester.get(`/api/projects/${id}/feedback/mine`).expect(200)
    expect(res.body.map((item) => item.text)).to.deep.equal(['Second', 'First'])
  })

  it('includes feedback you sent anonymously', async () => {
    const id = await makeProject(owner)
    await sendFeedback(playtester, id, 'Secret note', true)
    const res = await playtester.get(`/api/projects/${id}/feedback/mine`).expect(200)
    expect(res.body).to.have.length(1)
    expect(res.body[0].author).to.equal('Anonymous')
  })

  it('shows the status the owner picked', async () => {
    const id = await makeProject(owner)
    const feedbackId = await sendFeedback(playtester, id, 'Door is stuck')
    await owner.patch(`/api/feedback/${feedbackId}`).send({ status: 'Resolved' }).expect(200)
    const res = await playtester.get(`/api/projects/${id}/feedback/mine`).expect(200)
    expect(res.body[0].status).to.equal('Resolved')
  })

  it('does not send account ids', async () => {
    const id = await makeProject(owner)
    await sendFeedback(playtester, id, 'Check the fields')
    const res = await playtester.get(`/api/projects/${id}/feedback/mine`).expect(200)
    expect(res.body[0]).to.not.have.property('submitterId')
    expect(res.body[0]).to.not.have.property('_id')
  })
})
