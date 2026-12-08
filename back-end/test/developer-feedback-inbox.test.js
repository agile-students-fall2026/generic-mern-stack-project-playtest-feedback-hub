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
  return agent
}

describe('Persisted developer feedback inbox', () => {
  let owner, other, projectIds, ids
  before(async () => {
    owner = await signedIn()
    other = await signedIn()
    projectIds = []
    ids = []
    for (const [agent, name] of [[owner, 'First Game'], [owner, 'Second Game'], [other, 'Other Game']]) {
      const project = await agent.post('/api/projects').send({ name, developer: 'Developer' }).expect(201)
      projectIds.push(project.body.id)
      const sent = await other.post(`/api/projects/${project.body.id}/feedback`)
        .send({ category: 'art', feedback: name, anonymous: true }).expect(201)
      ids.push(sent.body.id)
    }
    await Feedback.updateOne({ id: ids[0] }, { submittedAt: new Date('2026-01-01T01:00:00Z') })
    await Feedback.updateOne({ id: ids[1] }, { submittedAt: new Date('2026-01-01T02:00:00Z') })
  })

  it('combines only owned projects and orders feedback by timestamp, newest first', async () => {
    const received = await owner.get('/api/feedback').expect(200)
    expect(received.body.map(item => item.id)).to.deep.equal([ids[1], ids[0]])
    expect(received.body.map(item => item.gameName)).to.deep.equal(['Second Game', 'First Game'])
    expect(received.headers['cache-control']).to.equal('no-store')
    for (const item of received.body) {
      expect(item.author).to.equal('Anonymous')
      for (const key of ['submitterId', '_id', '__v', 'createdAt', 'updatedAt']) expect(item).not.to.have.property(key)
    }
    const theirs = await other.get('/api/feedback').expect(200)
    expect(theirs.body.map(item => item.id)).to.deep.equal([ids[2]])
  })

  it('keeps submitted feedback history working alongside the received inbox', async () => {
    const mine = await other.get('/api/feedback/mine').expect(200)
    expect(mine.body.map(item => item.id)).to.have.members(ids)
    for (const item of mine.body) expect(item).not.to.have.property('submitterId')
    expect((await owner.get('/api/feedback/mine').expect(200)).body).to.deep.equal([])
  })

  it('uses the current project name after a rename', async () => {
    await Project.updateOne({ _id: projectIds[0] }, { name: 'Renamed Game' })
    const received = await owner.get('/api/feedback').expect(200)
    expect(received.body.find(item => item.id === ids[0]).gameName).to.equal('Renamed Game')
  })

  it('includes guest feedback without requiring a submitter account', async () => {
    const sent = await request(app).post(`/api/projects/${projectIds[0]}/feedback`)
      .send({ category: 'bugs', feedback: 'Guest issue' }).expect(201)
    const received = await owner.get('/api/feedback').expect(200)
    expect(received.body.map(item => item.id)).to.include(sent.body.id)
  })

  it('returns an empty inbox for a new account and rejects signed-out requests', async () => {
    const emptyOwner = await signedIn()
    expect((await emptyOwner.get('/api/feedback').expect(200)).body).to.deep.equal([])
    await request(app).get('/api/feedback').expect(401)
  })

  it('does not expose orphaned feedback after its project is deleted', async () => {
    await Project.deleteOne({ _id: projectIds[1] })
    const received = await owner.get('/api/feedback').expect(200)
    expect(received.body.map(item => item.id)).not.to.include(ids[1])
    expect(await Feedback.exists({ id: ids[1] })).not.to.equal(null)
  })
})
