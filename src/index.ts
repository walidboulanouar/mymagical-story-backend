import { serve } from '@hono/node-server'
import app from './app.js'

// Start the server
serve({
  fetch: app.fetch,
  port: 3002,
}, (info) => {
  console.log(`🚀 Server is running on http://localhost:${info.port}`)
  console.log(`📊 Health check: http://localhost:${info.port}/health`)
})
