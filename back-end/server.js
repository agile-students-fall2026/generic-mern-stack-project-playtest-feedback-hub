import './env.js'
import app from './app.js'
import { connectDatabase } from './db.js'

const port = process.env.PORT || 3000

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is missing, add it to back-end/.env (see .env.example)')
  process.exit(1)
}

try {
  await connectDatabase()
  console.log('Connected to MongoDB')
} catch (err) {
  console.error('Could not connect to MongoDB:', err.message)
  process.exit(1)
}

app.listen(port, () => {
  console.log(`Back-end listening on http://localhost:${port}`)
})
