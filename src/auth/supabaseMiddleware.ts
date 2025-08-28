// apps/api/src/auth/supabaseMiddleware.ts
import { supabase } from '../supabase/client.js'
import type { Context, MiddlewareHandler } from 'hono'
import type { User } from '@supabase/supabase-js'

// The Hono context will now have a user property
interface Env {
  Variables: {
    user: User | null
  }
}

export const authMiddleware: MiddlewareHandler<Env> = async (c, next) => {
  const authHeader = c.req.header('Authorization')
  let token = null

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7)
  }

  if (token) {
    const { data: { user }, error } = await supabase.auth.getUser(token)

    if (user) {
      c.set('user', user)
    } else {
      if (error) {
        console.error('JWT verification failed:', error.message)
      }
      c.set('user', null)
    }
  } else {
    c.set('user', null)
  }

  await next()
}