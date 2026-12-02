import { expect } from 'chai'
import mongoose from 'mongoose'
import { connectDatabase, databaseStatus } from '../db.js'

async function getError(uri) {
  try {
    await connectDatabase(uri)
  } catch (err) {
    return err
  }
  return null
}

describe('Database connection', () => {
  it('errors when MONGODB_URI is missing', async () => {
    for (const uri of ['', '   ', null]) {
      const error = await getError(uri)
      expect(error.message).to.include('MONGODB_URI is missing')
    }
  })

  it('errors on a bad connection string', async () => {
    const error = await getError('not-a-database-url')
    expect(error.message).to.include('should start with mongodb')
  })

  it('is connected to the test database', async () => {
    expect(databaseStatus()).to.equal('connected')
    const result = await mongoose.connection.db.admin().ping()
    expect(result.ok).to.equal(1)
  })

  it('can save and read a document', async () => {
    const collection = mongoose.connection.db.collection('connection_check')
    await collection.insertOne({ name: 'test' })
    const saved = await collection.findOne({ name: 'test' })
    expect(saved.name).to.equal('test')
    await collection.drop()
  })
})
