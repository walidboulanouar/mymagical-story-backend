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

  // Check if user is admin (look for admin auth token or specific header)
  const authHeader = c.req.header('Authorization');
  const isAdmin = authHeader?.includes('Bearer') || c.req.header('X-Admin-Access') === 'true';

  try {
    // Database connectivity check
    const dbStartTime = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    const dbResponseTime = Date.now() - dbStartTime;
    checks.checks.database = "healthy";

    // Add detailed DB info for admins
    if (isAdmin) {
      checks.checks.databaseDetails = {
        responseTime: `${dbResponseTime}ms`,
        connectionStatus: "healthy",
      };
    }
  } catch (error) {
    checks.checks.database = "unhealthy";
    checks.status = "unhealthy";
    console.error("Database health check failed:", error);

    if (isAdmin) {
      checks.checks.databaseDetails = {
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  try {
    // Supabase connectivity check
    const supabaseStartTime = Date.now();
    const { data } = await supabase.from('users').select('count').limit(1);
    const supabaseResponseTime = Date.now() - supabaseStartTime;
    checks.checks.supabase = "healthy";

    // Add detailed Supabase info for admins
    if (isAdmin) {
      checks.checks.supabaseDetails = {
        responseTime: `${supabaseResponseTime}ms`,
        connectionStatus: "healthy",
      };
    }
  } catch (error) {
    checks.checks.supabase = "unhealthy";
    checks.status = "unhealthy";
    console.error("Supabase health check failed:", error);

    if (isAdmin) {
      checks.checks.supabaseDetails = {
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  // Add admin-specific metrics
  if (isAdmin) {
    try {
      // Get system metrics for admin users
      const [userCount, adminTemplateCount, systemTemplateCount, totalTemplateCount] = await Promise.all([
        prisma.user.count(),
        prisma.storyTemplate.count({ where: { creatorId: { not: null }, isSystem: false } }),
        prisma.storyTemplate.count({ where: { isSystem: true } }),
        prisma.storyTemplate.count()
      ]);

      checks.checks.systemMetrics = {
        totalUsers: userCount,
        adminTemplates: adminTemplateCount,
        systemTemplates: systemTemplateCount,
        totalTemplates: totalTemplateCount,
        memoryUsage: process.memoryUsage(),
        uptime: process.uptime(),
        nodeVersion: process.version
      };
    } catch (error) {
      checks.checks.systemMetrics = {
        error: error instanceof Error ? error.message : String(error)
      };
      console.error("System metrics collection failed:", error);
    }
  }

  try {
    // CSG-001 Schema Test: Check if creatorId and isSystem fields work
    const testTemplate = await prisma.storyTemplate.create({
      data: {
        title: "CSG-001 Test Template",
        coverImageUrl: "https://via.placeholder.com/400x300/test.jpg",
        layoutJson: { test: "data" },
        creatorId: "8f4380c8-c998-40f5-9668-d023942e6ff7",
        isSystem: false
      },
      select: {
        id: true,
        title: true,
        creatorId: true,
        isSystem: true
      }
    });

    // Clean up test template
    await prisma.storyTemplate.delete({
      where: { id: testTemplate.id }
    });

    checks.checks.schema = "CSG-001 RESOLVED: creatorId and isSystem fields working";
    console.log("✅ CSG-001 Schema Test PASSED:", testTemplate);

  } catch (error) {
    checks.checks.schema = `CSG-001 FAILED: ${error instanceof Error ? error.message : String(error)}`;
    checks.status = "unhealthy";
    console.error("❌ CSG-001 Schema Test FAILED:", error);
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
