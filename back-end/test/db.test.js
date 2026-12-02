import { expect } from 'chai'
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
    expect(error).to.be.an('error')
  })

  it('returns the connection state', () => {
    expect(['disconnected', 'connected', 'connecting', 'disconnecting']).to.include(databaseStatus())
  })
})
