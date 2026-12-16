import { readdir, rm } from 'node:fs/promises'
import path from 'node:path'
import { expect } from 'chai'
import request from 'supertest'
import app from '../app.js'
import mongoose from 'mongoose'
import Project from '../models/Project.js'
import Feedback from '../models/Feedback.js'
import { uploadsDir } from '../routes/feedback.js'

let uploadProjectId

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

function listUploads() {
  return readdir(uploadsDir).catch(() => [])
}

function sendFeedback(projectId = uploadProjectId) {
  return request(app)
    .post(`/api/projects/${projectId}/feedback`)
    .field('category', 'art')
    .field('feedback', 'The water texture flickers.')
}

describe('Feedback image uploads', () => {
  let existing = []

  before(async () => {
    existing = await listUploads()
    const project = await Project.create({ ownerId: new mongoose.Types.ObjectId(), name: 'Upload Game', developer: 'Developer', submitted: '01/01/2026' })
    uploadProjectId = project.id
  })

  after(async () => {
    const created = (await listUploads()).filter((name) => !existing.includes(name))
    await Promise.all(created.map((name) => rm(path.join(uploadsDir, name), { force: true })))
  })

  it('saves an uploaded image and serves it from /uploads', async () => {
    const res = await sendFeedback().attach('images', png, { filename: 'shot.png', contentType: 'image/png' })
    expect(res.status).to.equal(201)
    expect(res.body.images).to.have.length(1)
    expect(res.body.images[0]).to.match(/^\/uploads\/[\w-]+\.png$/)
    const stored = await Feedback.findOne({ id: res.body.id }).lean()
    expect(stored.images).to.deep.equal(res.body.images)

    const image = await request(app).get(res.body.images[0])
    expect(image.status).to.equal(200)
    expect(image.headers['content-type']).to.equal('image/png')
    expect(image.headers['x-content-type-options']).to.equal('nosniff')
    expect(Buffer.compare(image.body, png)).to.equal(0)
  })

  it('still returns existing inline images in the owner inbox', async () => {
    const owner = request.agent(app)
    const account = { email: 'inline-images@example.com', password: 'test-password' }
    await owner.post('/api/auth/register').send(account).expect(201)
    await owner.post('/api/auth/login').send(account).expect(200)
    const project = await owner.post('/api/projects').send({ name: 'Legacy', developer: 'Owner' }).expect(201)
    const images = [`data:image/png;base64,${png.toString('base64')}`]
    await Feedback.create({ projectId: project.body.id, category: 'Art', text: 'Existing image', submitted: '12/16/2026', images })
    const res = await owner.get(`/api/projects/${project.body.id}/feedback`).expect(200)
    expect(res.body[0].images).to.deep.equal(images)
  })

  it('keeps uploaded images and image links together', async () => {
    const res = await sendFeedback()
      .field('anonymous', 'true')
      .field('imageUrls', JSON.stringify(['https://example.com/a.png']))
      .attach('images', png, { filename: 'a.png', contentType: 'image/png' })
    expect(res.status).to.equal(201)
    expect(res.body.author).to.equal('Anonymous')
    expect(res.body.images[0]).to.match(/^\/uploads\//)
    expect(res.body.images[1]).to.equal('https://example.com/a.png')
  })

  it('accepts form feedback with no images', async () => {
    const res = await sendFeedback()
    expect(res.status).to.equal(201)
    expect(res.body.images).to.deep.equal([])
    expect(res.body.author).to.equal('Playtester')
  })

  it('rejects files that are not images', async () => {
    const res = await sendFeedback().attach('images', Buffer.from('hello'), { filename: 'notes.txt', contentType: 'text/plain' })
    expect(res.status).to.equal(400)
    expect(res.body.error).to.include('PNG')
  })

  it('rejects SVG images', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')
    const res = await sendFeedback().attach('images', svg, { filename: 'a.svg', contentType: 'image/svg+xml' })
    expect(res.status).to.equal(400)
  })

  it('rejects more than 5 images', async () => {
    let req = sendFeedback()
    for (let i = 0; i < 6; i++) req = req.attach('images', png, { filename: `${i}.png`, contentType: 'image/png' })
    const res = await req
    expect(res.status).to.equal(400)
    expect(res.body.error).to.include('up to 5')
  })

  it('rejects images over 5 MB', async () => {
    const big = Buffer.alloc(5 * 1024 * 1024 + 1)
    const res = await sendFeedback().attach('images', big, { filename: 'big.png', contentType: 'image/png' })
    expect(res.status).to.equal(400)
    expect(res.body.error).to.include('5 MB')
  })

  it('rejects files sent under another field name', async () => {
    const res = await sendFeedback().attach('photo', png, { filename: 'a.png', contentType: 'image/png' })
    expect(res.status).to.equal(400)
  })

  it('does not save images when the feedback is invalid', async () => {
    const before = await listUploads()
    const res = await request(app)
      .post(`/api/projects/${uploadProjectId}/feedback`)
      .field('category', 'art')
      .field('feedback', '   ')
      .attach('images', png, { filename: 'a.png', contentType: 'image/png' })
    expect(res.status).to.equal(400)
    expect(await listUploads()).to.deep.equal(before)
  })

  it('returns 404 for an unknown project', async () => {
    const res = await sendFeedback('999').attach('images', png, { filename: 'a.png', contentType: 'image/png' })
    expect(res.status).to.equal(404)
  })

  it('rejects a link list that is not valid JSON', async () => {
    const res = await sendFeedback().field('imageUrls', 'not json')
    expect(res.status).to.equal(400)
  })

  it('returns 404 for an image that does not exist', async () => {
    const res = await request(app).get('/uploads/missing.png')
    expect(res.status).to.equal(404)
  })
})
