import { createRoute, z } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { prisma } from '../../db/index.js';
import { supabaseAuth } from '../../middleware/auth.js';

const storyTemplateSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  coverImageUrl: z.string(),
  previewPages: z.number().int(),
  creatorId: z.string().nullable(),
  isSystem: z.boolean(),
  createdAt: z.string().datetime(),
});

const responseSchema = z.object({
  templates: z.array(storyTemplateSchema),
  userId: z.string(), // Include current user ID for frontend filtering
});

export const getAllTemplatesRoute = createRoute({
  method: 'get',
  path: '/user/templates',
  tags: ['User'],
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: 'List of all story templates for a user to choose from.',
      content: {
        'application/json': {
          schema: responseSchema,
        },
      },
    },
    401: {
      description: 'Unauthorized',
      content: {
        'application/json': {
          schema: z.object({
            message: z.string(),
            error: z.string(),
          }),
        },
      },
    },
    500: {
      description: 'Internal server error',
      content: {
        'application/json': {
          schema: z.object({
            message: z.string(),
          }),
        },
      },
    },
  },
});

export const getAllTemplatesHandler = async (c: Context) => {
  try {
    // Get the authenticated user
    const user = c.get('user');
    if (!user || !user.id) {
      return c.json({
        message: 'Unauthorized',
        error: 'User authentication required'
      }, 401);
    }

    const templates = await prisma.storyTemplate.findMany({
      include: {
        _count: {
          select: {
            projects: true, // ✅ Added for usageCount
          },
        },
      },
    });

    // Format the response with proper date strings and usage count
    const formattedTemplates = templates.map(template => ({
      id: template.id,
      title: template.title,
      description: template.description,
      coverImageUrl: template.coverImageUrl,
      layoutJson: template.layoutJson,
      previewPages: template.previewPages,
      creatorId: template.creatorId,
      isSystem: template.isSystem,
      createdAt: template.createdAt.toISOString(),
      updatedAt: template.updatedAt.toISOString(), // ✅ Convert updatedAt to ISO string
      usageCount: template._count.projects, // ✅ Add usage count from projects relationship
    }));

    return c.json({
      templates: formattedTemplates,
      userId: user.id
    }, 200);
  } catch (error) {
    console.error('Error fetching templates:', error);
    return c.json({ message: 'Failed to fetch templates' }, 500);
  }
};