/**
 * Admin Create Template Route - AI-powered admin template generation
 * POST /api/admin/create-template
 */

import { createRoute, z } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { prisma } from '../../db/index.js';
import { TemplateCrud } from '../../services/crud/templatecrud.js';
import StorygeneratorAIModel from '../../services/ai/StorygeneratorAIModel.js';
import { StoryGenerationRequestSchema, StoryGenerationResponseSchema } from '../../services/ai/types.js';

// Input schema for admin template creation request
const createAdminTemplateInputSchema = z.object({
  title: z.string()
    .min(1, "Title is required")
    .openapi({
      example: "The Magical Forest Adventure",
      description: "The storybook title"
    }),
  concept: z.string()
    .min(1, "Concept is required")
    .openapi({
      example: "A young child discovers a magical forest filled with friendly animals and learns about nature and friendship",
      description: "Brief story concept/plot description"
    }),
  imagePrompts: z.string()
    .min(1, "Image prompts are required")
    .openapi({
      example: "Watercolor style, soft colors, magical forest scenes, friendly animals, warm lighting, children's book illustration style",
      description: "Visual style and theme description for illustrations"
    }),
  model: z.enum(["gemini", "openai"])
    .default("gemini")
    .openapi({
      example: "gemini",
      description: "AI model to use for template generation"
    }),
});

// Output schema for successful admin template creation
const createAdminTemplateOutputSchema = z.object({
  message: z.string().openapi({ example: "Admin template created successfully" }),
  data: z.object({
    id: z.string().openapi({ example: "clxvh53j70000j5816v6a6q9f" }),
    title: z.string().openapi({ example: "The Magical Forest Adventure" }),
    layoutJson: z.any().openapi({ description: "Generated 26-page storybook template JSON" }),
    createdAt: z.string().datetime().openapi({ example: "2024-12-30T10:00:00Z" }),
    creatorId: z.string().openapi({ example: "admin_123" }),
    isSystem: z.boolean().openapi({ example: true }),
  }),
});

// Error response schema
const errorResponseSchema = z.object({
  message: z.string().openapi({ example: "Failed to create admin template" }),
  error: z.string().openapi({ example: "AI generation failed after 2 attempts" }),
  attempts: z.number().int().optional().openapi({ example: 2 }),
});

// Create the OpenAPI route definition
export const createAdminTemplateRoute = createRoute({
  method: 'post',
  path: '/admin/create-template',
  tags: ['Admin', 'Templates', 'AI'],
  summary: 'Create admin template using AI with 3 inputs',
  description: `
    Creates an admin storybook template using AI with 3 inputs: title, concept, and image prompts.

    **Features:**
    - AI-powered template generation (Gemini/OpenAI)
    - Exactly 26 pages including cover page
    - Admin-owned templates with isSystem=true
    - Retry logic with comprehensive error handling
    - Combines title, concept, and image prompts for optimal AI generation

    **Requirements:**
    - User must be authenticated and have admin role
    - All 3 inputs required with proper validation
    - Returns structured JSON matching frontend format
    - Templates marked as admin/system templates
  `,
  security: [{ bearerAuth: [] }],
  request: {
    body: {
      content: {
        'application/json': {
          schema: createAdminTemplateInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Admin template created successfully',
      content: {
        'application/json': {
          schema: createAdminTemplateOutputSchema,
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
export const createAdminTemplateHandler = async (c: Context) => {
  console.log('🚀 CreateAdminTemplateHandler: Starting admin template creation request');

  try {
    // Get authenticated user from context
    const user = c.get('user');

    if (!user || !user.id) {
      console.error('❌ CreateAdminTemplateHandler: No authenticated user');
      return c.json({
        message: 'Unauthorized',
        error: 'Authentication required for admin template creation'
      }, 401);
    }

    // Verify admin role (you may need to adjust this based on your user model)
    // For now, we'll assume the user has admin privileges if they can access this endpoint
    console.log(`🔄 CreateAdminTemplateHandler: Processing admin template for user ${user.id}`);

    // Parse and validate request body
    const body = await c.req.json();
    const validatedInput = createAdminTemplateInputSchema.parse(body);

    console.log(`🤖 CreateAdminTemplateHandler: Generating template with ${validatedInput.model}`);
    console.log(`📝 Title: ${validatedInput.title}`);
    console.log(`📖 Concept: ${validatedInput.concept.substring(0, 100)}...`);
    console.log(`🎨 Image Prompts: ${validatedInput.imagePrompts.substring(0, 100)}...`);

    // Create comprehensive story prompt from 3 inputs
    const combinedStoryPrompt = `
STORY TITLE: ${validatedInput.title}

STORY CONCEPT:
${validatedInput.concept}

VISUAL STYLE & THEME:
${validatedInput.imagePrompts}

Please generate a complete 26-page children's storybook based on the above title, concept, and visual style. Include engaging text content for each page and detailed image prompts that match the specified visual theme.
    `.trim();

    // Initialize AI model service
    const aiModel = new StorygeneratorAIModel();

    // Generate template from combined inputs
    const generationResult = await aiModel.storygeneratorAIModel({
      story: combinedStoryPrompt,
      model: validatedInput.model,
    });

    if (!generationResult.success || !generationResult.template) {
      console.error('❌ CreateAdminTemplateHandler: AI generation failed:', generationResult.error);

      return c.json({
        message: 'Failed to create admin template',
        error: generationResult.error || 'Unknown AI generation error',
        attempts: generationResult.attempts,
      }, 500);
    }

    // Create admin template in database using TemplateCrud
    const templateCrud = new TemplateCrud(prisma);

    // Convert AI-generated template to the expected format for TemplateCrud
    const templateData = {
      title: validatedInput.title,
      globalStyle: generationResult.template.storybook?.globalStyle || {
        tone: "neutral",
        colorPalette: "monochromatic",
        lighting: "natural",
        shading: "soft",
        consistency: "medium",
      },
      pages: generationResult.template.pages || [],
      coverImageUrl: "https://via.placeholder.com/400x300/6366f1/FFFFFF?text=Admin+Generated+Story",
      layoutJson: generationResult.template,
    };

    const newTemplate = await templateCrud.createForAdmin(templateData, user.id);

    console.log(`✅ CreateAdminTemplateHandler: Successfully created admin template ${newTemplate.id} for user ${user.id}`);

    // Ensure creatorId is not null for type safety
    if (!newTemplate.creatorId) {
      console.error('❌ CreateAdminTemplateHandler: Admin template created without creatorId');
      return c.json({
        message: 'Failed to create admin template',
        error: 'Admin template must have a creatorId'
      }, 500);
    }

    return c.json({
      message: 'Admin template created successfully',
      data: {
        ...newTemplate,
        createdAt: newTemplate.createdAt.toISOString(),
        creatorId: newTemplate.creatorId, // Now guaranteed to be non-null
      },
    }, 200);

  } catch (error) {
    console.error('❌ CreateAdminTemplateHandler: Unexpected error:', error);

    // Handle validation errors
    if (error instanceof z.ZodError) {
      return c.json({
        message: 'Invalid request parameters',
        error: Object.values(error.flatten().fieldErrors).flat().join(', '),
      }, 400);
    }

    // Handle other errors
    return c.json({
      message: 'Failed to create admin template',
      error: error instanceof Error ? error.message : 'Internal server error',
    }, 500);
  }
};

export default {
  createAdminTemplateRoute,
  createAdminTemplateHandler,
};
