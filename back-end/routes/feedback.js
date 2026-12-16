import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import mongoose from 'mongoose'
import multer from 'multer'
import feedback from '../data/feedback.js'
import Project from '../models/Project.js'
import { requireUser } from './auth.js'
import { projectResponse } from './projects.js'
import Feedback from '../models/Feedback.js'

const router = express.Router()

const categories = ['Bugs', 'Gameplay', 'Art', 'Audio', 'Other']
const statuses = ['Complete', 'Incomplete', 'WIP', 'Resolved']
const maxTextLength = 2000
const maxImageUrls = 5
const maxUrlLength = 2048
const maxImageFiles = 5
const maxImageSize = 5 * 1024 * 1024
const imageTypes = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' }

export const uploadsDir = fileURLToPath(new URL('../uploads', import.meta.url))

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxImageSize, files: maxImageFiles },
  fileFilter(req, file, cb) {
    if (Object.hasOwn(imageTypes, file.mimetype)) return cb(null, true)
    req.rejectedImageType = true
    cb(null, false)
  },
})

async function findProject(id) {
  if (!mongoose.isObjectIdOrHexString(id)) return null
  return Project.findById(id)
}

function feedbackResponse(item) {
  const data = typeof item.toObject === 'function' ? item.toObject() : item

  const {
    submitterId,
    _id,
    __v,
    createdAt,
    updatedAt,
    ...safeFeedback
  } = data

  return safeFeedback
}

async function findReceivedFeedback(id, userId) {
  const item = await Feedback.findOne({ id })
  if (!item || !/^[a-f0-9]{24}$/i.test(item.projectId)) return null
  const ownedProject = await Project.exists({ _id: item.projectId, ownerId: userId })
  return ownedProject ? item : null
}

async function requireProject(req, res, next) {
  try {
    const project = await findProject(req.params.projectId)
    if (!project) {
      return res.status(404).json({ error: 'Project not found.' })
    }
    req.project = project
    next()
  } catch (error) {
    next(error)
  }
}

function receiveImages(req, res, next) {
  upload.array('images')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      const messages = {
        LIMIT_FILE_SIZE: 'Each image must be 5 MB or smaller.',
        LIMIT_FILE_COUNT: `You can upload up to ${maxImageFiles} images.`,
      }
      return res.status(400).json({ error: messages[err.code] ?? 'Could not read the uploaded images.' })
    }
    if (err) return next(err)
    if (req.rejectedImageType) return res.status(400).json({ error: 'Images must be PNG, JPEG, GIF or WebP files.' })
    next()
  })
}

function readImageUrls(value) {
  if (value === undefined) return []
  if (typeof value !== 'string') return value
  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}

async function saveImages(files) {
  if (files.length === 0) return []
  await mkdir(uploadsDir, { recursive: true })
  return Promise.all(files.map(async (file) => {
    const name = `${randomUUID()}.${imageTypes[file.mimetype]}`
    await writeFile(path.join(uploadsDir, name), file.buffer)
    return `/uploads/${name}`
  }))
}

function isWebUrl(value) {
  if (typeof value !== 'string' || value.length > maxUrlLength) return false
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol)
  } catch {
    return false
  }
}

// how many feedback items a project has for each status, only sent to the owner
async function feedbackSummary(projectId) {
  const summary = { total: 0, lastSubmitted: null }
  for (const status of statuses) summary[status] = 0
  const groups = await Feedback.aggregate([
    { $match: { projectId } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ])
  for (const group of groups) {
    if (statuses.includes(group._id)) summary[group._id] = group.count
    summary.total += group.count
  }
  const latest = await Feedback.findOne({ projectId }).sort({ submittedAt: -1 }).select('submitted').lean()
  if (latest) summary.lastSubmitted = latest.submitted
  return summary
}

// anyone can open a project page, isOwner tells the page whether to show the owner buttons
router.get('/projects/:projectId', async (req, res) => {
  const project = await findProject(req.params.projectId)
  if (!project) {
    return res.status(404).json({ error: 'Project not found.' })
  }
  const isOwner = Boolean(req.user) && project.ownerId.toString() === req.user.id
  const body = { ...projectResponse(project), isOwner }
  if (isOwner) body.feedbackSummary = await feedbackSummary(project.id)
  res.json(body)
})

router.get('/projects/:projectId/feedback', requireUser, async (req, res) => {
  const { projectId } = req.params
  const project = await findProject(projectId)
  if (!project || project.ownerId.toString() !== req.user.id) {
    return res.status(404).json({ error: 'Project not found.' })
  }
  const items = await Feedback.find({ projectId: project.id })
    .sort({ submittedAt: -1, _id: -1 })
    .lean()
  res.json(items.map(feedbackResponse))
})

// a signed in playtester's own feedback for one project, so the project page can show what they already sent
router.get('/projects/:projectId/feedback/mine', requireUser, requireProject, async (req, res) => {
  const items = await Feedback.find({ projectId: req.project.id, submitterId: req.user.id })
    .sort({ submittedAt: -1, _id: -1 })
    .lean()
  res.json(items.map(feedbackResponse))
})

// A playtester sends feedback to a project.
router.post('/projects/:projectId/feedback', requireProject, receiveImages, async (req, res) => {
  const { projectId } = req.params
  const { category, feedback: text, anonymous = false, imageUrls: rawImageUrls } = req.body ?? {}
  const imageUrls = readImageUrls(rawImageUrls)
  // The form sends lowercase values like "bugs"; developer pages show "Bugs".
  const label = categories.find((name) => name.toLowerCase() === String(category).toLowerCase())
  if (!label) return res.status(400).json({ error: `Choose a valid category: ${categories.join(', ')}.` })
  if (typeof text !== 'string' || !text.trim()) return res.status(400).json({ error: 'Feedback text is required.' })
  if (text.trim().length > maxTextLength) {
    return res.status(400).json({ error: `Feedback must be ${maxTextLength} characters or fewer.` })
  }
  if (!Array.isArray(imageUrls) || !imageUrls.every(isWebUrl)) {
    return res.status(400).json({ error: 'Image links must be http or https URLs.' })
  }
  if (imageUrls.length > maxImageUrls) {
    return res.status(400).json({ error: `You can add up to ${maxImageUrls} image links.` })
  }

  const uploadedImages = await saveImages(req.files ?? [])
  const project = req.project

  const item = await Feedback.create({
    id: randomUUID(),
    projectId: project.id,
    projectName : project.name,
    developer : project.developer,
    submitterId: req.user?.id ?? null,
    category: label,
    author: anonymous === true || anonymous === 'true'
      ? 'Anonymous'
      : (req.user?.displayName || 'Playtester'),
    submitted: new Date().toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' }),
    submittedAt: new Date(),
    status: 'Incomplete',
    text: text.trim(),
    images: [...uploadedImages, ...imageUrls],
  })

  res.status(201).json(feedbackResponse(item))
})

router.get('/feedback/mine', requireUser, async (req, res) => {
  res.set('Cache-Control', 'no-store')

  const items = await Feedback.find({
    submitterId: req.user.id,
  })
    .sort({ submittedAt: -1 })
    .lean()

  res.json(items.map(item => ({
    ...feedbackResponse(item),
    gameName: item.projectName,
    developer: item.developer,
  })))
})

router.get('/feedback', requireUser, async (req, res) => {
  const ownedProjects = await Project.find({ ownerId: req.user.id }).select('_id name').lean()
  const projectNames = new Map(ownedProjects.map(project => [project._id.toString(), project.name]))
  const items = await Feedback.find({ projectId: { $in: [...projectNames.keys()] } })
    .sort({ submittedAt: -1, _id: -1 })
    .lean()
  res.json(items.map(item => ({
    ...feedbackResponse(item),
    gameName: projectNames.get(item.projectId),
  })))
})

router.get('/feedback/:feedbackId', requireUser, async (req, res) => {
  const item = await findReceivedFeedback(req.params.feedbackId, req.user.id)
  if (!item) return res.status(404).json({ error: 'Feedback not found.' })
  res.json(feedbackResponse(item))
})

router.patch('/feedback/:feedbackId', requireUser, async (req, res) => {
  const item = await findReceivedFeedback(req.params.feedbackId, req.user.id)
  if (!item) return res.status(404).json({ error: 'Feedback not found.' })
  const { status } = req.body ?? {}
  if (!statuses.includes(status)) return res.status(400).json({ error: `Choose a valid status: ${statuses.join(', ')}.` })
  item.status = status
  await item.save()
  res.json(feedbackResponse(item))
})

export default router
