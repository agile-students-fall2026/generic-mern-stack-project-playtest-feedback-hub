import { expect } from 'chai'
import request from 'supertest'
import app from '../app.js'
import { randomUUID } from 'node:crypto'

let owner
let other

const testGameUrl = 'https://example.com/game'

async function signIn() {
  const credentials = { email: `project-${randomUUID()}@example.com`, password: 'test-password' }
  const agent = request.agent(app)
  await agent.post('/api/auth/register').send(credentials).expect(201)
  await agent.post('/api/auth/login').send(credentials).expect(200)
  return agent
}

before(async () => {
  owner = await signIn()
  other = await signIn()
})

describe('GET /api/projects', () => {
  it('requires an account', async () => {
    await request(app).get('/api/projects').expect(401)
  })

  it('lists only the projects created by the signed-in account', async () => {
    const project = await owner.post('/api/projects')
      .send({ name: 'Owned Game', developer: 'Test Developer', ownerId: 'another-account', gameUrl: testGameUrl }).expect(201)
    const ownList = await owner.get('/api/projects').expect(200)
    const otherList = await other.get('/api/projects').expect(200)
    expect(ownList.body.map(({ id }) => id)).to.include(project.body.id)
    expect(otherList.body).to.deep.equal([])
    expect(project.body).to.not.have.property('ownerId')
  })
})

describe('GET /api/projects/public', () => {
  it('finds public projects without revealing link-only projects or account IDs', async () => {
    const game = { name: 'Discovery Test', developer: 'Test Developer', gameUrl: testGameUrl }
    const publicProject = await owner.post('/api/projects').send(game).expect(201)
    const privateProject = await owner.post('/api/projects').send({ ...game, visibility: 'private' }).expect(201)
    const results = await request(app).get('/api/projects/public')
      .query({ search: 'DISCOVERY TEST', sort: 'alphabetical' }).expect(200)
    expect(results.body.map(({ id }) => id)).to.deep.equal([publicProject.body.id])
    expect(results.body[0]).to.not.have.property('ownerId')
    const linkedProject = await request(app).get(`/api/projects/${privateProject.body.id}`).expect(200)
    expect(linkedProject.body).to.not.have.property('ownerId')
  })
})

describe('POST /api/projects', () => {
  it('requires an account', async () => {
    await request(app).post('/api/projects').send({ name: 'Game', developer: 'Developer' }).expect(401)
  })
  it('creates a project', async () => {
    const res = await owner.post('/api/projects').send({
      name: 'Test Game',
      developer: 'Leo Chen',
      gameUrl: testGameUrl,
    })
    expect(res.status).to.equal(201)
    expect(res.body.name).to.equal('Test Game')
    expect(res.body.developer).to.equal('Leo Chen')
    expect(res.body.visibility).to.equal('public')
    expect(res.body.qrPath).to.equal(`/feedback?game=${res.body.id}`)
  })
  it('rejects a missing game name', async () => {
    const res = await owner.post('/api/projects').send({
      developer: 'Leo Chen',
    })
    expect(res.status).to.equal(400)
  })
  it('rejects a missing developer name', async () => {
    const res = await owner.post('/api/projects').send({
      name: 'Test Game',
    })
    expect(res.status).to.equal(400)
  })
  it('saves the game URL when creating a project', async () => {
    const res = await owner.post('/api/projects').send({
      name: 'Test Game',
      developer: 'Uwa Igbinedion',
      gameUrl: testGameUrl,
    })
    expect(res.status).to.equal(201)
    expect(res.body.gameUrl).to.equal(testGameUrl)
  })
  it('creates a project without a game URL', async () => {
    const res = await owner.post('/api/projects').send({
      name: 'Test Game',
      developer: 'Uwa Igbinedion',
    }).expect(201)
    expect(res.body.gameUrl).to.equal('')
  })
  it('accepts an empty game URL from the project form', async () => {
    const res = await owner.post('/api/projects')
      .field('name', 'No Link Game')
      .field('developer', 'Test Developer')
      .field('gameUrl', '')
      .expect(201)
    expect(res.body.gameUrl).to.equal('')
  })
  it('rejects an invalid game URL', async () => {
    const res = await owner.post('/api/projects').send({
      name: 'Test Game',
      developer: 'Uwa Igbinedion',
      gameUrl: 'invalid-url',
    })
    expect(res.status).to.equal(400)
  })
})
describe('PATCH /api/projects/:id', () => {
  it('lets the owner change the project', async () => {
    const project = await owner.post('/api/projects').send({
      name: 'Old Name',
      developer: 'Old Developer',
      gameUrl: testGameUrl,
    }).expect(201)
    const updated = await owner.patch(`/api/projects/${project.body.id}`).send({
      name: 'New Name',
      developer: 'New Developer',
      description: 'A new description',
      visibility: 'private',
    }).expect(200)
    expect(updated.body.name).to.equal('New Name')
    expect(updated.body.developer).to.equal('New Developer')
    expect(updated.body.description).to.equal('A new description')
    expect(updated.body.visibility).to.equal('private')
    expect(updated.body.gameUrl).to.equal(testGameUrl)
    expect(updated.body).to.not.have.property('ownerId')
  })

  it('rejects another account', async () => {
    const project = await owner.post('/api/projects').send({
      name: 'Owned Name',
      developer: 'Owner',
      gameUrl: testGameUrl,
    }).expect(201)
    await other.patch(`/api/projects/${project.body.id}`).send({
      name: 'Stolen Name',
    }).expect(403)
    const unchanged = await request(app).get(`/api/projects/${project.body.id}`).expect(200)
    expect(unchanged.body.name).to.equal('Owned Name')
  })

  it('requires an account', async () => {
    const project = await owner.post('/api/projects').send({
      name: 'Locked Game',
      developer: 'Owner',
      gameUrl: testGameUrl,
    }).expect(201)
    await request(app).patch(`/api/projects/${project.body.id}`).send({
      name: 'Changed',
    }).expect(401)
  })

  it('lets the owner update the game URL', async () => {
    const project = await owner.post('/api/projects').send({
      name: 'URL Game',
      developer: 'Owner',
      gameUrl: testGameUrl,
    }).expect(201)
    const newUrl = 'https://example.com/updated-game'
    const updated = await owner.patch(`/api/projects/${project.body.id}`).send({
      gameUrl: newUrl,
    }).expect(200)
    expect(updated.body.gameUrl).to.equal(newUrl)
  })

  it('lets the owner clear the game URL and keeps it empty on reload', async () => {
    const project = await owner.post('/api/projects').send({
      name: 'URL Game',
      developer: 'Owner',
      gameUrl: testGameUrl,
    }).expect(201)
    const url = `/api/projects/${project.body.id}`
    const updated = await owner.patch(url).send({ gameUrl: '   ' }).expect(200)
    expect(updated.body.gameUrl).to.equal('')
    const reloaded = await owner.get(url).expect(200)
    expect(reloaded.body.gameUrl).to.equal('')
  })

  it('rejects an invalid game URL when updating a project', async () => {
    const project = await owner.post('/api/projects').send({
      name: 'URL Game',
      developer: 'Owner',
      gameUrl: testGameUrl,
    }).expect(201)
    await owner.patch(`/api/projects/${project.body.id}`).send({
      gameUrl: 'invalid-url',
    }).expect(400)
    const unchanged = await owner.get(`/api/projects/${project.body.id}`).expect(200)
    expect(unchanged.body.gameUrl).to.equal(testGameUrl)
  })
})
