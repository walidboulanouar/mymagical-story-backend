import { handle } from '@hono/node-server/vercel'
import app from './app.js'

// Vercel Node.js serverless handler
export default handle(app)

// Force Node.js runtime (not Edge)
export const config = { runtime: 'nodejs' }

// Local development (optional)
if (process.env.NODE_ENV !== 'production') {
  setTimeout(async () => {
    try {
      const { serve } = await import('@hono/node-server')
      serve({
        fetch: app.fetch,
        port: 3002,
      }, (info) => {
        console.log(`🚀 Server is running on http://localhost:${info.port}`)
        console.log(`📊 Health check: http://localhost:${info.port}/health`)
      })
    } catch (err) {
      console.error('❌ Failed to start local server:', err)
    }
  }, 100)
}
