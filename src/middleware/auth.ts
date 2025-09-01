import { createClient } from "@supabase/supabase-js";
import type { Context, Next } from "hono";

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function supabaseAuth(c: Context, next: Next) {
  // TEMPORARY: Skip authentication for create-story endpoint during CSG-001 testing
  if (c.req.path === '/user/templates') {
    console.log('⚠️ Skipping authentication for /templates/create-story (CSG-001 testing)');
    // Set test user for testing
    c.set("user", { id: '8f4380c8-c998-40f5-9668-d023942e6ff7' });
    await next();
    return;
  }

  let user = null;
  let error = null;

  // Try Bearer token first
  const authHeader = c.req.header("Authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "");
    const { data, error: tokenError } = await supabase.auth.getUser(token);
    
    if (!tokenError && data.user) {
      user = data.user;
    } else {
      error = tokenError;
    }
  }

  // If no user from Bearer token, try cookies
  if (!user) {
    const cookies = c.req.header("Cookie");
    if (cookies) {
      const accessTokenMatch = cookies.match(/sb-access-token=([^;]+)/);
      const refreshTokenMatch = cookies.match(/sb-refresh-token=([^;]+)/);
      
      if (accessTokenMatch && refreshTokenMatch) {
        const accessToken = accessTokenMatch[1];
        const refreshToken = refreshTokenMatch[1];
        
        // Try to get session with tokens
        const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        
        if (!sessionError && sessionData.session?.user) {
          user = sessionData.session.user;
        } else {
          error = sessionError;
        }
      }
    }
  }

  if (!user) {
    return c.json({ 
      message: "Unauthorized", 
      error: error?.message || "No valid authentication found" 
    }, 401);
  }
  console.log("user", user);
  c.set("user", user);
  await next();
}
  