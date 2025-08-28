// apps/api/src/routes/protected.ts
import { Hono } from 'hono'
import { authMiddleware } from '../auth/supabaseMiddleware.js'
import type { User } from '@supabase/supabase-js'

type Env = {
  Variables: {
    user: User | null
  }
}

const protectedApi = new Hono<Env>()

protectedApi.use('*', authMiddleware)

protectedApi.get('/', (c) => {
  const user = c.get('user')

  if (!user) {
    return c.json({ error: 'Unauthorized' }, 401)
  }

  return c.json({
    message: 'This is a protected route.',
    user: {
      id: user.id,
      email: user.email,
    },
  })
})

export default protectedApi