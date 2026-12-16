import { randomUUID } from 'node:crypto'
import express from 'express'
import projects from '../data/projects.js'
import Project from '../models/Project.js'
import { requireUser } from './auth.js'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import multer from 'multer'
import Feedback from '../models/Feedback.js'

const uploadDir = fileURLToPath(new URL('../uploads', import.meta.url))
const imageTypes = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' }
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter(req, file, cb) {
        if (Object.hasOwn(imageTypes, file.mimetype)) return cb(null, true)
        req.rejectedImageType = true
        cb(null, false)
    },
})

const router = express.Router()

function isValidGameUrl(value) {
    if (typeof value != 'string'){
        return false
    }

    const trimmed = value.trim()

    if (!trimmed || trimmed.length > 2048) {
        return false
    }

    try {
        const url = new URL(trimmed)
        return (
            (url.protocol === 'http:' || url.protocol === 'https:') &&
            Boolean(url.hostname)
        )
    } catch {
        return false
    }
}

export function projectResponse(project) {
    const { _id, __v, ownerId, ...fields } = project.toObject
        ? project.toObject()
        : project

    return {
        id: _id.toString(),
        ...fields,
    }
}

router.get('/projects', requireUser, async (req, res) => {
    const projects = await Project.find({ ownerId: req.user.id })
        .sort({ createdAt: -1 })

    res.json(projects.map(projectResponse))
})

router.get('/projects/public', async (req, res) => {
    const { search = '', sort = 'newest' } = req.query

    const filter = { visibility: 'public' }

    if (typeof search === 'string' && search.trim()) {
        const searchTerm = new RegExp(
            search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
            'i'
        )

        filter.$or = [
            { name: searchTerm },
            { developer: searchTerm },
        ]
    }

    let sortOption = { createdAt: -1 }

    if (sort === 'alphabetical') {
        sortOption = { name: 1 }
    } else if (sort === 'oldest') {
        sortOption = { createdAt: 1 }
    }

    const projects = await Project.find(filter).sort(sortOption)

    res.json(projects.map(projectResponse))
})

router.post('/projects', requireUser, (req, res, next) => {
    upload.single('image')(req, res, (err) => {
        if (err) {
            return res.status(400).json({
                error: 'Image must be 5 MB or smaller.'
            })
        }

        next()
    })
}, async (req, res) => {
    const {
        name,
        developer,
        description = '',
        gameUrl,
        visibility = 'public'
    } = req.body ?? {}

    if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ error: 'Game name is required' })
    }

    if (typeof developer !== 'string' || !developer.trim()) {
        return res.status(400).json({ error: 'Developer name is required' })
    }

    if (gameUrl !== undefined && gameUrl.trim() !== '' && !isValidGameUrl(gameUrl)) {
        return res.status(400).json({ 
            error: 'Game URL must be valid starting with http:// or https://' 
        })
    }

    if (typeof description !== 'string') {
        return res.status(400).json({ error: 'Description must be a string' })
    }

    if (!['public', 'private'].includes(visibility)) {
        return res.status(400).json({
            error: 'Visibility must be either public or private'
        })
    }

    if (req.rejectedImageType) {
        return res.status(400).json({
            error: 'Image must be a PNG, JPEG, GIF, or WebP file.'
        })
    }

    let image = typeof req.body.image === 'string' ? req.body.image : ''

    if (req.file) {
        image = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`
    }

    const project = new Project({
        ownerId: req.user.id,
        name: name.trim(),
        developer: developer.trim(),
        description: description.trim(),
        gameUrl: typeof gameUrl === 'string' ? gameUrl.trim() : '',
        submitted: new Date().toLocaleDateString('en-US'),
        image,
        visibility,
    })
    project.qrPath = `/feedback?game=${project._id.toString()}`
    await project.save()

    res.status(201).json(projectResponse(project))
})

router.patch('/projects/:id', requireUser, async (req, res) => {
    const project = await Project.findById(req.params.id)
    if (!project) {
        return res.status(404).json({ error: 'Project not found.' })
    }
    if (project.ownerId.toString() !== req.user.id) {
        return res.status(403).json({
            error: 'You can only edit your own projects.'
        })
    }
    const { name, developer, description, gameUrl, visibility } = req.body ?? {}
    if (name !== undefined) {
        if (typeof name !== 'string' || !name.trim()) {
            return res.status(400).json({ error: 'Game name is required' })
        }
        project.name = name.trim()
    }
    if (developer !== undefined) {
        if (typeof developer !== 'string' || !developer.trim()) {
            return res.status(400).json({ error: 'Developer name is required' })
        }
        project.developer = developer.trim()
    }
    if (description !== undefined) {
        if (typeof description !== 'string') {
            return res.status(400).json({ error: 'Description must be a string' })
        }
        project.description = description.trim()
    }
    if (gameUrl !== undefined) {
        if (typeof gameUrl !== 'string') {
            return res.status(400).json({ 
                error: 'Game URL must be a string.'
            })
        }

        if (gameUrl.trim() !== '' && !isValidGameUrl(gameUrl)) {
            return res.status(400).json({ 
                error: 'Game URL must be valid starting with http:// or https://' 
            })
        }

        project.gameUrl = gameUrl.trim()
    }
    if (visibility !== undefined) {
        if (!['public', 'private'].includes(visibility)) {
            return res.status(400).json({
                error: 'Visibility must be either public or private'
            })
        }
        project.visibility = visibility
    }
    await project.save()
    res.json(projectResponse(project))
})

router.delete('/projects/:id', requireUser, async (req, res) => {
    const project = await Project.findById(req.params.id)

    if (!project) {
        return res.status(404).json({ error: 'Project not found.' })
    }

    if (project.ownerId.toString() !== req.user.id) {
        return res.status(403).json({
            error: 'You can only delete your own projects.'
        })
    }

    await Feedback.deleteMany({ projectId: project._id })
    await project.deleteOne()

    res.status(204).end()
})

export default router