import { MongoMemoryServer } from 'mongodb-memory-server'
import { connectDatabase, disconnectDatabase } from '../db.js'

let mongo

process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'test-jwt-secret'

export const mochaHooks = {
  async beforeAll() {
    this.timeout(120000)
    mongo = await MongoMemoryServer.create()
    await connectDatabase(mongo.getUri())
  },

  async afterAll() {
    await disconnectDatabase()
    await mongo?.stop()
  },
}
