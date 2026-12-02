import mongoose from 'mongoose'

export async function connectDatabase(uri = process.env.MONGODB_URI) {
  if (typeof uri !== 'string' || !uri.trim()) {
    throw new Error('MONGODB_URI is missing, add it to back-end/.env (see .env.example)')
  }
  if (!/^mongodb(\+srv)?:\/\//.test(uri.trim())) {
    throw new Error('MONGODB_URI should start with mongodb:// or mongodb+srv://')
  }
  await mongoose.connect(uri.trim(), { serverSelectionTimeoutMS: 10000 })
  return mongoose.connection
}

export function disconnectDatabase() {
  return mongoose.disconnect()
}

export function databaseStatus() {
  return mongoose.STATES[mongoose.connection.readyState] ?? 'unknown'
}
