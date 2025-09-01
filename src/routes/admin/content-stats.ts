/**
 * Admin Content Statistics Route - Get project statistics and data
 * GET /api/admin/content-stats
 */

import { createRoute, z } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { prisma } from '../../db/index.js';

// Response schema for project data
const projectResponseSchema = z.object({
  id: z.string(),
  title: z.string(),
  userEmail: z.string(),
  userName: z.string().nullable(),
  status: z.string(),
  generationDate: z.string(),
  pageCount: z.number(),
  fileSize: z.string(),
  templateTitle: z.string().nullable(),
});

// Full response schema for content statistics
const contentStatsResponseSchema = z.object({
  message: z.string().openapi({ example: 'Content statistics retrieved successfully' }),
  data: z.array(projectResponseSchema),
  total: z.number(),
  summary: z.object({
    totalProjects: z.number(),
    completedProjects: z.number(),
    draftProjects: z.number(),
    pendingProjects: z.number(),
    failedProjects: z.number(),
    totalUsersWithProjects: z.number(),
    averageProjectsPerUser: z.number(),
  }),
});

// Error response schema
const errorResponseSchema = z.object({
  message: z.string().openapi({ example: 'Failed to retrieve content statistics' }),
  error: z.string().openapi({ example: 'Database connection failed' }),
});

// Create the OpenAPI route definition
export const getContentStatsRoute = createRoute({
  method: 'get',
  path: '/admin/content-stats',
  tags: ['Admin', 'Content', 'Statistics'],
  summary: 'Get comprehensive project statistics and data',
  description: `
    Retrieves all projects with user information, status counts, and statistics.

    **Features:**
    - Complete project list with user details
    - Status breakdown (completed, draft, pending, failed)
    - User engagement metrics
    - Template usage statistics
    - Admin-only access with proper authentication

    **Returns:**
    - Project list with user and template data
    - Comprehensive statistics for dashboard overview
    - Proper admin authentication required
  `,
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: 'Content statistics retrieved successfully',
      content: {
        'application/json': {
          schema: contentStatsResponseSchema,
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
export const getContentStatsHandler = async (c: Context) => {
  console.log('🚀 GetContentStatsHandler: Starting admin content statistics request');

  try {
    // Get authenticated user from context
    const user = c.get('user');

    if (!user || !user.id) {
      console.error('❌ GetContentStatsHandler: No authenticated user');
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
      console.error('❌ GetContentStatsHandler: User does not have admin role');
      return c.json({
        message: 'Forbidden',
        error: 'Admin role required for this operation'
      }, 403);
    }

    console.log(`🔒 Admin user ${user.id} accessing content statistics`);

    // Get all projects with user and template information
    const projects = await prisma.project.findMany({
      select: {
        id: true,
        title: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        user: {
          select: {
            id: true,
            email: true,
            name: true,
          }
        },
        template: {
          select: {
            title: true,
          }
        },
        _count: {
          select: {
            uploadedImages: true,
          }
        }
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    // Transform data to match frontend interface
    const transformedProjects = projects.map((project) => {
      // Calculate file size (rough estimate based on images)
      const imageCount = project._count.uploadedImages;
      const estimatedFileSize = imageCount > 0
        ? `${(imageCount * 0.5).toFixed(1)} MB` // Rough estimate: 0.5MB per image
        : '0 MB';

      return {
        id: project.id,
        title: project.title || 'Untitled Project',
        userEmail: project.user.email,
        userName: project.user.name,
        status: project.status,
        generationDate: project.createdAt.toISOString().split('T')[0], // Format as YYYY-MM-DD
        pageCount: 26, // Default to 26 pages (standard storybook)
        fileSize: estimatedFileSize,
        templateTitle: project.template?.title || null,
      };
    });

    // Calculate summary statistics
    const totalProjects = projects.length;
    const completedProjects = projects.filter(p => p.status === 'COMPLETED').length;
    const draftProjects = projects.filter(p => p.status === 'DRAFT').length;
    const purchasedProjects = projects.filter(p => p.status === 'PURCHASED').length;

    // Get unique users with projects
    const uniqueUsersWithProjects = new Set(projects.map(p => p.user.id)).size;
    const averageProjectsPerUser = uniqueUsersWithProjects > 0
      ? (totalProjects / uniqueUsersWithProjects).toFixed(1)
      : '0';

    console.log(`✅ GetContentStatsHandler: Retrieved ${totalProjects} projects successfully`);
    console.log(`📊 Stats: ${completedProjects} completed, ${draftProjects} draft, ${purchasedProjects} purchased`);

    return c.json({
      message: 'Content statistics retrieved successfully',
      data: transformedProjects,
      total: totalProjects,
      summary: {
        totalProjects,
        completedProjects,
        draftProjects,
        pendingProjects: 0, // No PENDING status in enum
        failedProjects: 0,  // No FAILED status in enum
        totalUsersWithProjects: uniqueUsersWithProjects,
        averageProjectsPerUser: parseFloat(averageProjectsPerUser),
      }
    }, 200);

  } catch (error) {
    console.error('❌ GetContentStatsHandler: Unexpected error:', error);

    return c.json({
      message: 'Failed to retrieve content statistics',
      error: error instanceof Error ? error.message : 'Internal server error',
    }, 500);
  }
};

export default {
  getContentStatsRoute,
  getContentStatsHandler,
};
