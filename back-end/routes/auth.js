import { Router } from 'express'
import { randomBytes, randomUUID, scrypt as deriveKey, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import jwt from 'jsonwebtoken'
import { body, matchedData, validationResult } from 'express-validator'
import User from '../models/User.js'
import PasswordReset from '../models/PasswordReset.js'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import multer from 'multer'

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
const uploadsDir = fileURLToPath(new URL('../uploads', import.meta.url))
const maxImageSize = 5 * 1024 * 1024
const imageTypes = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
}
const profileImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxImageSize },
  fileFilter(req, file, cb) {
    if (Object.hasOwn(imageTypes, file.mimetype)) {
      return cb(null, true)
    }

    cb(new Error('Images must be PNG, JPEG, GIF or WebP files.'))
  },
})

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

const emailCheck = () => body('email').isString().trim().toLowerCase().isLength({ max: 254 }).matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)
const passwordCheck = (min = 8) => body('password').isString().isLength({ min, max: 128 })

// sends back a 400 with this message if any check failed
function validate(message) {
  return (req, res, next) => {
    if (!validationResult(req).isEmpty()) return res.status(400).json({ error: message })
    next()
  }
}

router.post('/register', emailCheck(), passwordCheck(), validate('Enter a valid email and a password of 8–128 characters.'), async (req, res) => {
  const input = matchedData(req)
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

router.post('/login', emailCheck(), passwordCheck(1), validate('Enter a valid email and password.'), async (req, res) => {
  const input = matchedData(req)
  const user = await User.findOne({ email: input.email })
  // still hash something when there's no account so it takes the same time
  if (!user) await scrypt(input.password, 'unregistered-account', 64)
  if (!user || !(await user.checkPassword(input.password))) {
    return res.status(401).json({ error: 'Incorrect email or password.' })
  }
  signIn(res, user)
  res.json({ user: user.toJSON() })
})

router.post('/change-password', requireUser, passwordCheck(), validate('Password must be between 8 and 128 characters.'), async (req, res) => {
    const { password } = matchedData(req)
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

// The demo returns the link to the browser. Keep both ends of that flow
// closed outside tests and explicitly configured development servers.
function requireDemoRecovery(req, res, next) {
  if (process.env.NODE_ENV === 'test' || process.env.NODE_ENV === 'development') {
    return next()
  }
  return res.status(404).json({ error: 'Password recovery is unavailable.' })
}

router.post('/forgot-password', requireDemoRecovery, emailCheck(), validate('Enter a valid email address.'), async (req, res) => {
    const { email } = matchedData(req)
    const user = await User.findOne({ email })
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

router.post('/reset-password', requireDemoRecovery, body('token').isString(), passwordCheck(), validate('Invalid reset request or password.'), async (req, res) => {
    const { token, password } = matchedData(req)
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

router.put(
  '/display-name',
  requireUser,
  body('displayName')
    .isString()
    .trim()
    .isLength({ min: 1, max: 30 }),
  validate('Display name must be between 1 and 30 characters.'),
  async (req, res) => {
    const { displayName } = matchedData(req)

    const user = await User.findById(req.user.id)

    if (!user) {
      return res.status(401).json({
        error: 'Please sign in to continue.',
      })
    }

    user.displayName = displayName
    await user.save()

    res.json({
      user: user.toJSON(),
    })
  }
)

router.put('/profile-image', requireUser, (req, res, next) => {
  profileImageUpload.single('image')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          error: 'Profile pictures must be 5 MB or smaller.',
        })
      }

      return res.status(400).json({
        error: 'Could not upload the image.',
      })
    }

    if (err) {
      return res.status(400).json({
        error: err.message,
      })
    }

    next()
  })
}, async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      error: 'Please select an image.',
    })
  }

  const user = await User.findById(req.user.id)

  if (!user) {
    return res.status(401).json({
      error: 'Please sign in to continue.',
    })
  }

  await mkdir(uploadsDir, { recursive: true })

  const extension = imageTypes[req.file.mimetype]
  const filename = `${randomUUID()}.${extension}`

  await writeFile(
    path.join(uploadsDir, filename),
    req.file.buffer
  )

  user.profileImage = `/uploads/${filename}`
  await user.save()

  res.json({
    user: user.toJSON(),
  })
})

router.get('/me', requireUser, (req, res) => res.json({ user: req.user }))

router.post('/logout', (req, res) => {
  res.clearCookie(sessionCookie, cookieOptions)
  res.sendStatus(204)
})

export default router
