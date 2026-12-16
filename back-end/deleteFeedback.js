import mongoose from 'mongoose'
import Feedback from './models/Feedback.js'
import dotenv from 'dotenv'

dotenv.config({ path: './.env' })

console.log('MongoDB URI loaded:', !!process.env.MONGODB_URI)

await mongoose.connect(process.env.MONGODB_URI)

const result = await Feedback.deleteMany({})

console.log(`Deleted ${result.deletedCount} feedback records.`)

await mongoose.disconnect()