import { createRoute } from "@hono/zod-openapi";
import { z } from "@hono/zod-openapi";
import type { Context } from "hono";
import { prisma } from "../db/index.js";
import { supabase } from "../supabase/client.js";

export const healthCheckRoute = createRoute({
  method: "get",
  path: "/health",
  tags: ["Health"],
  responses: {
    200: {
      description: "Service is healthy",
      content: {
        "application/json": {
          schema: z.object({
            status: z.string(),
            timestamp: z.string(),
            environment: z.string(),
            checks: z.object({
              database: z.string(),
              supabase: z.string()
            })
          })
        }
      }
    },
    500: {
      description: "Service is unhealthy",
      content: {
        "application/json": {
          schema: z.object({
            status: z.string(),
            timestamp: z.string(),
            error: z.string()
          })
        }
      }
    },
  },
});

export const healthCheckHandler = async (c: Context) => {
  const checks = {
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    status: "healthy",
    checks: {} as any,
  };

  try {
    // Database connectivity check
    await prisma.$queryRaw`SELECT 1`;
    checks.checks.database = "healthy";
  } catch (error) {
    checks.checks.database = "unhealthy";
    checks.status = "unhealthy";
    console.error("Database health check failed:", error);
  }

  try {
    // Supabase connectivity check
    const { data } = await supabase.from('users').select('count').limit(1);
    checks.checks.supabase = "healthy";
  } catch (error) {
    checks.checks.supabase = "unhealthy";
    checks.status = "unhealthy";
    console.error("Supabase health check failed:", error);
  }

  const statusCode = checks.status === "healthy" ? 200 : 500;

  if (statusCode === 500) {
    // Return error format for 500 response
    return c.json({
      status: checks.status,
      timestamp: checks.timestamp,
      error: "Service is unhealthy"
    }, statusCode);
  }

  // Return success format for 200 response
  return c.json(checks, statusCode);
};
