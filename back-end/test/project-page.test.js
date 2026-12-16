import { expect } from 'chai'
import request from 'supertest'
import { randomUUID } from 'node:crypto'
import app from '../app.js'

async function signIn() {
  const credentials = { email: `page-${randomUUID()}@example.com`, password: 'test-password' }
  const agent = request.agent(app)
  await agent.post('/api/auth/register').send(credentials).expect(201)
  await agent.post('/api/auth/login').send(credentials).expect(200)
  return agent
}

async function makeProject(owner, fields = {}) {
  const res = await owner.post('/api/projects')
    .send({ name: 'Page Test Game', developer: 'Page Dev', description: 'A small test game', gameUrl: 'https://example.com/game', ...fields })
    .expect(201)
  return res.body.id
}

describe('Project page', () => {
  let owner
  let playtester

  before(async () => {
    owner = await signIn()
    playtester = await signIn()
  })

  it('tells the owner it is their project', async () => {
    const id = await makeProject(owner)
    const res = await owner.get(`/api/projects/${id}`).expect(200)
    expect(res.body.isOwner).to.equal(true)
    expect(res.body.name).to.equal('Page Test Game')
    expect(res.body.description).to.equal('A small test game')
    expect(res.body.gameUrl).to.equal('https://example.com/game')
  })

  it('lets a playtester view the project but not as the owner', async () => {
    const id = await makeProject(owner)
    const res = await playtester.get(`/api/projects/${id}`).expect(200)
    expect(res.body.isOwner).to.equal(false)
    expect(res.body.name).to.equal('Page Test Game')
    expect(res.body.gameUrl).to.equal('https://example.com/game')
  })

  it('works when nobody is signed in', async () => {
    const id = await makeProject(owner)
    const res = await request(app).get(`/api/projects/${id}`).expect(200)
    expect(res.body.isOwner).to.equal(false)
  })

  it('still opens private projects with the link so QR codes work', async () => {
    const id = await makeProject(owner, { visibility: 'private' })
    const res = await playtester.get(`/api/projects/${id}`).expect(200)
    expect(res.body.visibility).to.equal('private')
    expect(res.body.isOwner).to.equal(false)
  })

  it('never sends the owner id', async () => {
    const id = await makeProject(owner)
    for (const viewer of [owner, playtester, request(app)]) {
      const res = await viewer.get(`/api/projects/${id}`).expect(200)
      expect(res.body).to.not.have.property('ownerId')
    }
  })

  it('returns 404 for a project that does not exist', async () => {
    await playtester.get('/api/projects/not-a-real-id').expect(404)
    await playtester.get('/api/projects/64b7f0c2a1b2c3d4e5f60718').expect(404)
  })

  it('does not let a playtester delete the project', async () => {
    const id = await makeProject(owner)
    await playtester.delete(`/api/projects/${id}`).expect(403)
    await request(app).delete(`/api/projects/${id}`).expect(401)
    await playtester.get(`/api/projects/${id}`).expect(200)
  })

  it('does not let a playtester read the project feedback', async () => {
    const id = await makeProject(owner)
    await playtester.get(`/api/projects/${id}/feedback`).expect(404)
    await request(app).get(`/api/projects/${id}/feedback`).expect(401)
    await owner.get(`/api/projects/${id}/feedback`).expect(200)
  })

  it('still lets a playtester send feedback to it', async () => {
    const id = await makeProject(owner)
    await playtester.post(`/api/projects/${id}/feedback`)
      .send({ category: 'bugs', feedback: 'The door does not open.', anonymous: false, imageUrls: [] })
      .expect(201)
    const res = await owner.get(`/api/projects/${id}/feedback`).expect(200)
    expect(res.body).to.have.length(1)
  })

  it('is gone for everyone after the owner deletes it', async () => {
    const id = await makeProject(owner)
    await owner.delete(`/api/projects/${id}`).expect(204)
    await owner.get(`/api/projects/${id}`).expect(404)
    await playtester.get(`/api/projects/${id}`).expect(404)
  })
})
