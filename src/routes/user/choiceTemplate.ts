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
      select: {
        id: true,
        title: true,
        description: true,
        coverImageUrl: true,
        previewPages: true,
        creatorId: true,
        isSystem: true,
        createdAt: true,
      },
    });

    // Format the response with proper date strings
    const formattedTemplates = templates.map(template => ({
      ...template,
      createdAt: template.createdAt.toISOString(),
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