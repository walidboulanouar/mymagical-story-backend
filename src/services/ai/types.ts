/**
 * Zod schemas for AI story generation validation and type safety
 */

import { z } from "zod";

// Page Schema - Individual page structure
export const PageSchema = z.object({
  page: z.number().int().min(1).max(26),
  spread: z.object({
    firstPage: z.number().int(),
    lastPage: z.number().int(),
  }),
  side: z.enum(["left", "right"]),
  text: z.string().nullable(),
  imagePrompt: z.string().min(10), // Ensure detailed prompts
});

// Global Style Schema - Storybook visual style
export const GlobalStyleSchema = z.object({
  tone: z.string().min(5),
  colorPalette: z.string().min(5),
  lighting: z.string().min(5),
  shading: z.string().min(5),
  consistency: z.string().min(5),
});

// StoryBook Template Schema - Complete 26-page template
export const StoryBookTemplateSchema = z.object({
  storybook: z.object({
    title: z.string().min(1).max(100),
    globalStyle: GlobalStyleSchema,
  }),
  pages: z.array(PageSchema).length(26, "Template must have exactly 26 pages"), // Exactly 26 pages
});

// Request Schema - Input validation
export const StoryGenerationRequestSchema = z.object({
  story: z.string().min(10, "Story must be at least 10 characters").max(10000, "Story must be less than 10,000 characters"),
  model: z.enum(["gemini", "openai"]),
});

// Response Schema - Output validation
export const StoryGenerationResponseSchema = z.object({
  success: z.boolean(),
  template: StoryBookTemplateSchema.optional(),
  error: z.string().optional(),
  attempts: z.number().int().min(0).max(3).optional(), // Allow 0 for cache hits
  model: z.string().optional(),
  cached: z.boolean().optional(), // Indicate if result came from cache
});

// Error Schema - AI error handling
export const AIErrorSchema = z.object({
  message: z.string(),
  code: z.string().optional(),
  status: z.number().int().optional(),
  retryable: z.boolean().optional(),
});

// Retry Configuration Schema
export const RetryConfigSchema = z.object({
  maxAttempts: z.number().int().min(1).max(5).default(2),
  delayMs: z.number().int().min(100).max(10000).default(1000),
  backoffMultiplier: z.number().min(1).max(3).default(1.5),
});

// Export inferred TypeScript types
export type StoryBookTemplate = z.infer<typeof StoryBookTemplateSchema>;
export type Page = z.infer<typeof PageSchema>;
export type StoryGenerationRequest = z.infer<typeof StoryGenerationRequestSchema>;
export type StoryGenerationResponse = z.infer<typeof StoryGenerationResponseSchema>;
export type AIError = z.infer<typeof AIErrorSchema>;
export type RetryConfig = z.infer<typeof RetryConfigSchema>;
