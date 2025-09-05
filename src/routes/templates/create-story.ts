/**
 * Create Story Route - AI-powered story to template conversion
 * POST /api/templates/create-story
 */

import { createRoute, z } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { prisma } from '../../db/index.js';
import StorygeneratorAIModel from '../../services/ai/StorygeneratorAIModel.js';
import { StoryGenerationRequestSchema, StoryGenerationResponseSchema } from '../../services/ai/types.js';

// Input schema for story creation request
const createStoryInputSchema = z.object({
  story: z.string()
    .min(10, "Story must be at least 10 characters long")
    .max(10000, "Story must be less than 10,000 characters")
    .openapi({
      example: "Once upon a time, there was a curious little dragon named Ember who lived in a magical valley...",
      description: "The user's natural language story to convert into a 26-page template"
    }),
  model: z.enum(["gemini", "openai"])
    .default("openai")
    .openapi({
      example: "openai",
      description: "AI model to use for story conversion"
    }),
});

// Output schema for successful story creation
const createStoryOutputSchema = z.object({
  message: z.string().openapi({ example: "Story converted to template successfully" }),
  data: z.object({
    id: z.string().openapi({ example: "clxvh53j70000j5816v6a6q9f" }),
    title: z.string().openapi({ example: "The Curious Little Dragon" }),
    layoutJson: z.any().openapi({ description: "Generated 26-page storybook template JSON" }),
    createdAt: z.string().datetime().openapi({ example: "2024-12-30T10:00:00Z" }),
    creatorId: z.string().nullable().openapi({ example: "user_123" }),
    isSystem: z.boolean().openapi({ example: false }),
  }),
});

// Error response schema
const errorResponseSchema = z.object({
  message: z.string().openapi({ example: "Failed to convert story to template" }),
  error: z.string().openapi({ example: "AI generation failed after 2 attempts" }),
  attempts: z.number().int().optional().openapi({ example: 2 }),
});

// Create the OpenAPI route definition
export const createStoryRoute = createRoute({
  method: 'post',
  path: '/templates/create-story',
  tags: ['Templates', 'AI'],
  summary: 'Convert natural language story to 26-page template',
  description: `
    Converts a user's natural language story into a structured 26-page storybook template using AI.

    **Features:**
    - AI-powered story conversion (Gemini/OpenAI)
    - Exactly 26 pages including cover page
    - Private templates owned by creator
    - Retry logic with user feedback
    - Comprehensive validation

    **Requirements:**
    - User must be authenticated
    - Story must be 10-10,000 characters
    - Returns structured JSON matching frontend format
  `,
  // TEMPORARILY DISABLED FOR TESTING CSG-001
  // security: [{ bearerAuth: [] }],
  request: {
    body: {
      content: {
        'application/json': {
          schema: createStoryInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Story successfully converted to template',
      content: {
        'application/json': {
          schema: createStoryOutputSchema,
        },
      },
    },
    400: {
      description: 'Invalid request parameters',
      content: {
        'application/json': {
          schema: errorResponseSchema,
        },
      },
    },
    401: {
      description: 'Unauthorized - User not authenticated',
      content: {
        'application/json': {
          schema: z.object({
            message: z.string().openapi({ example: "Unauthorized" }),
            error: z.string().openapi({ example: "Authentication required" }),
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
export const createStoryHandler = async (c: Context) => {
  console.log('🚀 CreateStoryHandler: Starting story conversion request');

  try {
    // Get authenticated user from context
    // TEMPORARY: Use test user ID for CSG-001 testing
    let user = c.get('user');

    // If no authenticated user (auth disabled), use test user ID
    if (!user || !user.id) {
      console.log('⚠️ CreateStoryHandler: Using test user ID for CSG-001 testing');
      return c.json({
        message: "No user ID available",
        error: "Authentication required for story creation"
      }, 400)
    }

    if (!user.id) {
      console.error('❌ CreateStoryHandler: No user ID available');
      return c.json({
        message: 'No user ID',
        error: 'User ID required',
      }, 400);
    }

    // Parse and validate request body
    const body = await c.req.json();
    const validatedInput = createStoryInputSchema.parse(body);

    console.log(`🔄 CreateStoryHandler: Processing story for user ${user.id} using ${validatedInput.model}`);

    // Initialize AI model service
    const aiModel = new StorygeneratorAIModel();

    // Generate template from story
    const generationResult = await aiModel.storygeneratorAIModel({
      story: validatedInput.story,
      model: validatedInput.model,
    });

    if (!generationResult.success || !generationResult.template) {
      console.error('❌ CreateStoryHandler: AI generation failed:', generationResult.error);

      return c.json({
        message: 'Failed to convert story to template',
        error: generationResult.error || 'Unknown AI generation error',
        attempts: generationResult.attempts,
      }, 500);
    }

    // Create template in database
    const templateData = {
      title: generationResult.template.storybook.title,
      coverImageUrl: "https://via.placeholder.com/400x300/8B5CF6/FFFFFF?text=AI+Generated+Story", // Default placeholder image
      layoutJson: generationResult.template,
      creatorId: user.id,
      isSystem: false, // User-generated templates are never system templates
    };

    const newTemplate = await prisma.storyTemplate.create({
      data: templateData,
      select: {
        id: true,
        title: true,
        layoutJson: true,
        createdAt: true,
        creatorId: true,
        isSystem: false,
      },
    });

    console.log(`✅ CreateStoryHandler: Successfully created template ${newTemplate.id} for user ${user.id}`);

    return c.json({
      message: 'Story converted to template successfully',
      data: {
        ...newTemplate,
        createdAt: newTemplate.createdAt.toISOString(),
        isSystem: false,
      },
    }, 200);

  } catch (error) {
    console.error('❌ CreateStoryHandler: Unexpected error:', error);

    // Handle validation errors
    if (error instanceof z.ZodError) {
      return c.json({
        message: 'Invalid request parameters',
        error: Object.values(error.flatten().fieldErrors).flat().join(', '),
      }, 400);
    }

    // Handle other errors
    return c.json({
      message: 'Failed to convert story to template',
      error: error instanceof Error ? error.message : 'Internal server error',
    }, 500);
  }
};

export default {
  createStoryRoute,
  createStoryHandler,
};
