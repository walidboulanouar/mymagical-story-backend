/**
 * Admin Users Route - Get all users with subscription and project data
 * GET /api/admin/users
 */

import { createRoute, z } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { prisma } from '../../db/index.js';

// Response schema for user data
const userResponseSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string().nullable(),
  role: z.string(),
  signupDate: z.string(),
  lastActivity: z.string(),
  plan: z.string(),
  status: z.string(),
  projectsUsed: z.number(),
  projectsLimit: z.number(),
});

// Full response schema for users list
const usersListResponseSchema = z.object({
  message: z.string().openapi({ example: 'Users retrieved successfully' }),
  data: z.array(userResponseSchema),
  total: z.number().openapi({ example: 150 }),
  summary: z.object({
    totalUsers: z.number(),
    activeSubscriptions: z.number(),
    totalProjects: z.number(),
    completedProjects: z.number(),
  }),
});

// Error response schema
const errorResponseSchema = z.object({
  message: z.string().openapi({ example: 'Failed to retrieve users' }),
  error: z.string().openapi({ example: 'Database connection failed' }),
});

// Create the OpenAPI route definition
export const getUsersRoute = createRoute({
  method: 'get',
  path: '/admin/users',
  tags: ['Admin', 'Users'],
  summary: 'Get all users with subscription and project statistics',
  description: `
    Retrieves all users with their subscription status, project usage, and activity data.

    **Features:**
    - Complete user profile information
    - Current subscription status and limits
    - Project usage statistics
    - Admin-only access with proper authentication

    **Returns:**
    - User list with subscription and project data
    - Summary statistics for dashboard overview
    - Proper admin authentication required
  `,
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: 'Users retrieved successfully',
      content: {
        'application/json': {
          schema: usersListResponseSchema,
        },
      },
    },
    401: {
      description: 'Unauthorized - Admin authentication required',
      content: {
        'application/json': {
          schema: z.object({
            message: z.string().openapi({ example: "Unauthorized" }),
            error: z.string().openapi({ example: "Admin authentication required" }),
          }),
        },
      },
    },
    403: {
      description: 'Forbidden - Admin role required',
      content: {
        'application/json': {
          schema: z.object({
            message: z.string().openapi({ example: "Forbidden" }),
            error: z.string().openapi({ example: "Admin role required" }),
          }),
        },
      },
    },
    500: {
      description: 'Internal server error',
      content: {
        'application/json': {
          schema: errorResponseSchema,
        },
      },
    },
  },
});

// Handler function
export const getUsersHandler = async (c: Context) => {
  console.log('🚀 GetUsersHandler: Starting admin users request');

  try {
    // Get authenticated user from context
    const user = c.get('user');

    if (!user || !user.id) {
      console.error('❌ GetUsersHandler: No authenticated user');
      return c.json({
        message: 'Unauthorized',
        error: 'Authentication required for admin access'
      }, 401);
    }

    // Check if user has admin role
    const authenticatedUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { role: true }
    });

    if (!authenticatedUser || authenticatedUser.role !== 'ADMIN') {
      console.error('❌ GetUsersHandler: User does not have admin role');
      return c.json({
        message: 'Forbidden',
        error: 'Admin role required for this operation'
      }, 403);
    }

    console.log(`🔒 Admin user ${user.id} accessing users data`);

    // Get all users with their subscription and project data
    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true,
        updatedAt: true,
        subscriptions: {
          where: {
            status: 'ACTIVE'
          },
          select: {
            status: true,
            digitalBooksUsed: true,
            digitalBookQuota: true,
            currentPeriodEnd: true,
          },
          orderBy: {
            createdAt: 'desc'
          },
          take: 1
        },
        projects: {
          select: {
            status: true,
            createdAt: true,
            updatedAt: true,
          }
        },
        _count: {
          select: {
            projects: true
          }
        }
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    // Transform data to match frontend interface
    const transformedUsers = users.map((user) => {
      const activeSubscription = user.subscriptions[0];
      const totalProjects = user._count.projects;
      const completedProjects = user.projects.filter(p => p.status === 'COMPLETED').length;

      // Determine subscription plan and status
      let plan = 'Free';
      let status = 'Inactive';

      if (activeSubscription) {
        // Map subscription status to plan
        if (activeSubscription.digitalBookQuota >= 50) {
          plan = 'Pro';
        } else if (activeSubscription.digitalBookQuota >= 10) {
          plan = 'Starter';
        }

        // Map subscription status
        switch (activeSubscription.status) {
          case 'ACTIVE':
            status = 'Active';
            break;
          case 'CANCELLED':
            status = 'Cancelled';
            break;
          case 'PAST_DUE':
            status = 'Suspended';
            break;
          case 'EXPIRED':
            status = 'Expired';
            break;
          default:
            status = 'Inactive';
        }
      }

      // Get last activity (most recent project update or user update)
      const lastProjectActivity = user.projects.length > 0
        ? Math.max(...user.projects.map(p => p.updatedAt.getTime()))
        : null;

      const lastActivity = lastProjectActivity
        ? new Date(lastProjectActivity)
        : user.updatedAt;

      return {
        id: user.id,
        email: user.email,
        name: user.name || user.email.split('@')[0], // Fallback to email prefix if no name
        role: user.role,
        signupDate: user.createdAt.toISOString().split('T')[0], // Format as YYYY-MM-DD
        lastActivity: lastActivity.toISOString().split('T')[0], // Format as YYYY-MM-DD
        plan,
        status,
        projectsUsed: totalProjects,
        projectsLimit: activeSubscription?.digitalBookQuota || 3, // Default free limit
      };
    });

    // Calculate summary statistics
    const totalUsers = users.length;
    const activeSubscriptions = users.filter(u => u.subscriptions.length > 0).length;
    const totalProjects = users.reduce((sum, u) => sum + u._count.projects, 0);
    const completedProjects = users.reduce((sum, u) => {
      return sum + u.projects.filter(p => p.status === 'COMPLETED').length;
    }, 0);

    console.log(`✅ GetUsersHandler: Retrieved ${totalUsers} users successfully`);

    return c.json({
      message: 'Users retrieved successfully',
      data: transformedUsers,
      total: totalUsers,
      summary: {
        totalUsers,
        activeSubscriptions,
        totalProjects,
        completedProjects,
      }
    }, 200);

  } catch (error) {
    console.error('❌ GetUsersHandler: Unexpected error:', error);

    return c.json({
      message: 'Failed to retrieve users',
      error: error instanceof Error ? error.message : 'Internal server error',
    }, 500);
  }
};

export default {
  getUsersRoute,
  getUsersHandler,
};
