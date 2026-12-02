import { Router } from 'express'
import { randomBytes, randomUUID, scrypt as deriveKey, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import jwt from 'jsonwebtoken'
import User from '../models/User.js'
import PasswordReset from '../models/PasswordReset.js'

const scrypt = promisify(deriveKey)
const sessionLifetime = 24 * 60 * 60 * 1000
const sessionCookie = 'pfh_session'
const cookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
}
const resetTokenLifetime = 15 * 60 * 1000
const hashToken = token => createHash('sha256').update(token).digest('hex')

function sessionToken(req) {
  const prefix = `${sessionCookie}=`
  return (req.headers.cookie || '').split(';').map(part => part.trim())
    .find(part => part.startsWith(prefix))?.slice(prefix.length)
}

function jwtSecret() {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is missing')
  return process.env.JWT_SECRET
}

function signIn(res, user) {
  const token = jwt.sign({ version: user.tokenVersion }, jwtSecret(), {
    algorithm: 'HS256',
    subject: user.id,
    expiresIn: sessionLifetime / 1000,
    jwtid: randomUUID(),
  })
  res.cookie(sessionCookie, token, { ...cookieOptions, maxAge: sessionLifetime })
}

export async function identifyUser(req, res, next) {
  const token = sessionToken(req)
  if (!token) return next()
  const secret = jwtSecret()
  let payload
  try {
    payload = jwt.verify(token, secret, { algorithms: ['HS256'] })
  } catch {
    return next()
  }
  const user = await User.findById(payload.sub)
  if (user && user.tokenVersion === payload.version) req.user = user.toJSON()
  next()
}

export function requireUser(req, res, next) {
  res.set('Cache-Control', 'no-store')
  if (!req.user) return res.status(401).json({ error: 'Please sign in to continue.' })
  next()
}

const router = Router()
// JSON-only mutations prevent cross-site HTML forms from changing auth state.
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  if (req.method === 'POST' && !req.is('application/json')) {
    return res.status(415).json({ error: 'Send requests as application/json.' })
  }
  next()
})

function credentials(req) {
  const { email, password } = req.body || {}
  if (typeof email !== 'string' || typeof password !== 'string') return null
  const normalized = email.trim().toLowerCase()
  if (normalized.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) || !password || password.length > 128) return null
  return { email: normalized, password }
}

router.post('/register', async (req, res) => {
  const input = credentials(req)
  if (!input || input.password.length < 8) {
    return res.status(400).json({ error: 'Enter a valid email and a password of 8–128 characters.' })
  }
  if (await User.exists({ email: input.email })) {
    return res.status(409).json({ error: 'An account with this email already exists.' })
  }
  const user = new User({ email: input.email })
  await user.setPassword(input.password)
  try {
    await user.save()
  } catch (err) {
    // the unique email index catches two sign ups with the same email at once
    if (err.code === 11000) return res.status(409).json({ error: 'An account with this email already exists.' })
    throw err
  }
  res.status(201).json({ user: user.toJSON() })
})

router.post('/login', async (req, res) => {
  const input = credentials(req)
  if (!input) return res.status(400).json({ error: 'Enter a valid email and password.' })
  const user = await User.findOne({ email: input.email })
  // still hash something when there's no account so it takes the same time
  if (!user) await scrypt(input.password, 'unregistered-account', 64)
  if (!user || !(await user.checkPassword(input.password))) {
    return res.status(401).json({ error: 'Incorrect email or password.' })
  }
  signIn(res, user)
  res.json({ user: user.toJSON() })
})

router.post('/change-password', requireUser, async (req, res) => {
    const { password } = req.body || {}
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
        return res.status(400).json({
            error: 'Password must be between 8 and 128 characters.'
        })
    }
    const user = await User.findById(req.user.id)
    if (!user) {
        return res.status(401).json({
            error: 'Please sign in to continue.'
        })
    }
    await user.setPassword(password)
    user.tokenVersion += 1
    await user.save()
    signIn(res, user)
    res.json({ message: 'Password updated successfully.' })
})

router.post('/forgot-password', async (req, res) => {
    const { email } = req.body || {}
    if (typeof email !== 'string') {
        return res.status(400).json({ error: 'Enter a valid email address.' })
    }
    const normalizedEmail = email.trim().toLowerCase()
    const user = await User.findOne({ email: normalizedEmail })
    const message = 'If an account exists with this email, password reset instructions will be sent.'
    if (!user) {
        return res.json({ message })
    }
    // a new link replaces any old ones
    await PasswordReset.deleteMany({ user: user._id })
    const token = randomBytes(32).toString('hex')
    await PasswordReset.create({
        user: user._id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + resetTokenLifetime)
    })
    const resetUrl = `http://localhost:5173/reset-password?token=${token}`
    return res.json({message, resetUrl})
})

router.post('/reset-password', async (req, res) => {
    const { token, password } = req.body || {}
    if (
        typeof token !== 'string' || typeof password !== 'string' || password.length < 8 || password.length > 128) {
        return res.status(400).json({
            error: 'Invalid reset request or password.'
        })
    }
    // delete the token as we read it so the same link can't be used twice
    const reset = await PasswordReset.findOneAndDelete({ tokenHash: hashToken(token) })
    const expired = !reset || reset.expiresAt.getTime() <= Date.now()
    const user = expired ? null : await User.findById(reset.user)
    if (!user) {
        return res.status(400).json({
            error: 'This password reset link is invalid or expired.'
        })
    }
    await user.setPassword(password)
    user.tokenVersion += 1
    await user.save()
    await PasswordReset.deleteMany({ user: user._id })
    return res.json({
        message: 'Password reset successfully.'
    })
})

router.get('/me', requireUser, (req, res) => res.json({ user: req.user }))

export default router
