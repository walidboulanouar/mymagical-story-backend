import OpenAI from 'openai';
import { z } from 'zod';

// Initialize OpenAI client
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Define schemas for storybook generation
export const StoryPageSchema = z.object({
  page: z.number(),
  spread: z.object({
    firstPage: z.number(),
    lastPage: z.number(),
  }),
  side: z.enum(['full', 'left', 'right']),
  text: z.string().nullable().optional(),
  imagePrompt: z.string().nullable().optional(),
});

export const StoryTemplateSchema = z.object({
  title: z.string().min(1, 'Template title is required'),
  globalStyle: z.object({
    tone: z.string().min(1, 'Tone is required'),
    colorPalette: z.string().min(1, 'Color Palette is required'),
    lighting: z.string().min(1, 'Lighting is required'),
    shading: z.string().min(1, 'Shading is required'),
    consistency: z.string().min(1, 'Consistency is required'),
  }),
  pages: z.array(StoryPageSchema).min(1, 'At least one page is required.'),
});

// Image generation schema for structured outputs
export const ImageGenerationResponseSchema = z.object({
  imageUrl: z.string().url(),
  description: z.string(),
  style: z.string(),
  aspectRatio: z.string(),
});

// Function to generate storybook template using OpenAI structured outputs
export async function generateStorybookTemplate(
  userPrompt: string,
  theme?: string,
  existingImages?: string[]
): Promise<z.infer<typeof StoryTemplateSchema>> {
  try {
    const systemPrompt = `You are a professional children's storybook creator. Generate a complete storybook template based on the user's request.

Guidelines:
- Create engaging, age-appropriate content for children
- Include both text and image prompts for each page
- Ensure alternating layout: odd pages get images, even pages get text
- Make the story educational and fun
- Use vivid, descriptive language for image prompts
- Keep text concise but engaging
- Follow children's book formatting conventions

${theme ? `Theme/Style: ${theme}` : ''}
${existingImages ? `Reference images available: ${existingImages.join(', ')}` : ''}`;

    const response = await openai.chat.completions.create({
      model: "gpt-4.1-2025-04-14",
      messages: [
        {
          role: "system",
          content: systemPrompt
        },
        {
          role: "user",
          content: `Create a children's storybook about: ${userPrompt}`
        }
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "storybook_template",
          schema: {
            type: "object",
            properties: {
              title: { type: "string" },
              globalStyle: {
                type: "object",
                properties: {
                  tone: { type: "string" },
                  colorPalette: { type: "string" },
                  lighting: { type: "string" },
                  shading: { type: "string" },
                  consistency: { type: "string" }
                },
                required: ["tone", "colorPalette", "lighting", "shading", "consistency"],
                additionalProperties: false
              },
              pages: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    page: { type: "integer", minimum: 1, maximum: 26 },
                    spread: {
                      type: "object",
                      properties: {
                        firstPage: { type: "integer" },
                        lastPage: { type: "integer" }
                      },
                      required: ["firstPage", "lastPage"],
                      additionalProperties: false
                    },
                    side: { type: "string", enum: ["full", "left", "right"] },
                    text: { type: ["string", "null"] },
                    imagePrompt: { type: "string", minLength: 10 }
                  },
                  required: ["page", "spread", "side", "text", "imagePrompt"],
                  additionalProperties: false
                },
                minItems: 26,
                maxItems: 26
              }
            },
            required: ["title", "globalStyle", "pages"],
            additionalProperties: false
          },
          strict: true
        }
      },
    });

    const message = response.choices[0]?.message;
    if (message?.content) {
      const parsedContent = JSON.parse(message.content);
      return StoryTemplateSchema.parse(parsedContent);
    }

    throw new Error("Failed to generate structured storybook template");
  } catch (error) {
    console.error("Error generating storybook template:", error);
    throw error;
  }
}

// Function to generate image using OpenAI's DALL-E with structured outputs
export async function generateStoryImage(
  prompt: string,
  style?: string,
  aspectRatio: string = "3:4"
): Promise<z.infer<typeof ImageGenerationResponseSchema>> {
  try {
    const enhancedPrompt = `Create a children's storybook illustration: ${prompt}

Style guidelines:
- Children's book illustration style
- Vibrant, engaging colors
- Age-appropriate content
- Clear focal points
- ${style || 'Professional illustration style'}
- Aspect ratio: ${aspectRatio}

The image should be suitable for a children's storybook page.`;

    const response = await openai.images.generate({
      model: "dall-e-3",
      prompt: enhancedPrompt,
      size: aspectRatio === "3:4" ? "1024x1024" : "1024x1024",
      quality: "standard",
      n: 1,
    });

    const imageUrl = response.data?.[0]?.url;
    if (!imageUrl) {
      throw new Error("No image URL received from OpenAI");
    }

    return ImageGenerationResponseSchema.parse({
      imageUrl,
      description: prompt,
      style: style || "Professional children's illustration",
      aspectRatio,
    });
  } catch (error) {
    console.error("Error generating image:", error);
    throw error;
  }
}

// Export the client for direct usage if needed
export { openai };
