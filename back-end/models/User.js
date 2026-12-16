import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import mongoose from 'mongoose'

const scrypt = promisify(scryptCallback)

const userSchema = new mongoose.Schema(
  {
    displayName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 30,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    passwordHash: { type: String, required: true },
    passwordSalt: { type: String, required: true },
    tokenVersion: { type: Number, default: 0 },
    profileImage: { type: String, default: '', },
  },
  { timestamps: true },
)

userSchema.methods.setPassword = async function (password) {
  this.passwordSalt = randomBytes(16).toString('hex')
  const hash = await scrypt(password, this.passwordSalt, 64)
  this.passwordHash = hash.toString('hex')
}

userSchema.methods.checkPassword = async function (password) {
  const hash = await scrypt(password, this.passwordSalt, 64)
  return timingSafeEqual(hash, Buffer.from(this.passwordHash, 'hex'))
}

// only send id and email to the front end, never the password hash
// added profile picture
userSchema.set('toJSON', {
  transform: (doc, ret) => ({
    id: ret._id.toString(),
    email: ret.email,
    profileImage: ret.profileImage,
    displayName: ret.displayName,
  }),
})

const User = mongoose.model('User', userSchema)

export default User