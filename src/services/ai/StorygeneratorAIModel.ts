/**
 * StorygeneratorAIModel - Unified AI service for story-to-template conversion
 * Handles Gemini and OpenAI integration with retry logic and validation
 */

import { GoogleGenAI, Type } from "@google/genai";
import {
  StoryBookTemplate,
  StoryGenerationRequest,
  StoryGenerationResponse,
  AIError,
  RetryConfig,
  StoryBookTemplateSchema,
} from "./types.js";
import { STORY_GENERATION_SYSTEM_PROMPT } from "./systemPrompt.js";
import { storyCache } from "../cache/storyCache.js";

export class StorygeneratorAIModel {
  private geminiClient: GoogleGenAI;
  private retryConfig: RetryConfig;

  constructor() {
    // Initialize Gemini client with correct API
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is required");
    }

    this.geminiClient = new GoogleGenAI({
      apiKey: apiKey,
    });

    // Default retry configuration
    this.retryConfig = {
      maxAttempts: 2,
      delayMs: 1000,
      backoffMultiplier: 1.5,
    };
  }

  /**
   * Main method for story generation - unified interface
   * @param request Story generation request with story text and model preference
   * @returns Promise with generation result
   */
  async storygeneratorAIModel(request: StoryGenerationRequest): Promise<StoryGenerationResponse> {
    console.log(`🔄 StorygeneratorAIModel: Starting story generation with ${request.model}`);

    // Check cache first for similar stories
    const cachedResult = storyCache.get(request.story);
    if (cachedResult) {
      console.log(`🎯 StorygeneratorAIModel: Cache hit! Using cached result`);
      return {
        success: true,
        template: cachedResult,
        attempts: 0, // Cache hit, no API calls
        model: request.model,
        cached: true,
      };
    }

    console.log(`📝 StorygeneratorAIModel: Cache miss, proceeding with AI generation`);

    // Validate input
    try {
      const validatedRequest = {
        story: request.story,
        model: request.model,
      };

      const result = await this.executeWithRetry(validatedRequest);

      // Cache the successful result
      if (result.success && result.template) {
        storyCache.set(request.story, result.template);
        console.log(`💾 StorygeneratorAIModel: Result cached for future use`);
      }

      return result;
    } catch (error) {
      console.error(`❌ StorygeneratorAIModel: Input validation failed:`, error);
      return {
        success: false,
        error: "Invalid input parameters",
        attempts: 1,
        model: request.model,
      };
    }
  }

  /**
   * Execute generation with retry logic
   */
  private async executeWithRetry(request: StoryGenerationRequest): Promise<StoryGenerationResponse> {
    let lastError: string = "";
    let attempts = 0;

    for (let attempt = 1; attempt <= this.retryConfig.maxAttempts; attempt++) {
      attempts = attempt;

      try {
        console.log(`🔄 StorygeneratorAIModel: Attempt ${attempt}/${this.retryConfig.maxAttempts}`);

        // Choose generation method based on model preference
        const result = request.model === 'openai'
          ? await this.generateWithOpenAI(request.story)
          : await this.generateWithGemini(request.story);

        // With structured output, the template is already validated by the AI API
        console.log(`✅ StorygeneratorAIModel: Successfully generated template on attempt ${attempt}`);
        return {
          success: true,
          template: result,
          attempts,
          model: request.model,
        };

      } catch (error) {
        lastError = error instanceof Error ? error.message : "Unknown error occurred";

        console.error(`❌ StorygeneratorAIModel: Attempt ${attempt} failed:`, lastError);

        // If this isn't the last attempt, wait before retrying
        if (attempt < this.retryConfig.maxAttempts) {
          const delay = this.retryConfig.delayMs * Math.pow(this.retryConfig.backoffMultiplier, attempt - 1);
          console.log(`⏳ StorygeneratorAIModel: Waiting ${delay}ms before retry...`);
          await this.delay(delay);
        }
      }
    }

    // All attempts failed
    console.error(`❌ StorygeneratorAIModel: All ${this.retryConfig.maxAttempts} attempts failed`);
    return {
      success: false,
      error: `Failed after ${this.retryConfig.maxAttempts} attempts. Last error: ${lastError}`,
      attempts,
      model: request.model,
    };
  }

  /**
   * Generate story using Gemini AI with structured output
   */
  private async generateWithGemini(story: string): Promise<StoryBookTemplate> {
    console.log(`🤖 StorygeneratorAIModel: Calling Gemini API for story generation`);

    try {
      const prompt = `${STORY_GENERATION_SYSTEM_PROMPT}

User Story to Convert:
${story}

IMPORTANT: Generate exactly 26 pages following the JSON structure. Each page must have both "text" and "imagePrompt" fields.`;

      // Use the correct new API with structured output
      const response = await this.geminiClient.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              storybook: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  globalStyle: {
                    type: Type.OBJECT,
                    properties: {
                      tone: { type: Type.STRING },
                      colorPalette: { type: Type.STRING },
                      lighting: { type: Type.STRING },
                      shading: { type: Type.STRING },
                      consistency: { type: Type.STRING },
                    },
                    required: ["tone", "colorPalette", "lighting", "shading", "consistency"],
                  },
                },
                required: ["title", "globalStyle"],
              },
              pages: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    page: { type: Type.INTEGER, minimum: 1, maximum: 26 },
                    spread: {
                      type: Type.OBJECT,
                      properties: {
                        firstPage: { type: Type.INTEGER },
                        lastPage: { type: Type.INTEGER },
                      },
                      required: ["firstPage", "lastPage"],
                    },
                    side: { type: Type.STRING, enum: ["left", "right"] },
                    text: { type: [Type.STRING, Type.NULL] },
                    imagePrompt: { type: Type.STRING, minLength: 10 },
                  },
                  required: ["page", "spread", "side", "text", "imagePrompt"],
                },
                minItems: 26,
                maxItems: 26,
              },
            },
            required: ["storybook", "pages"],
            propertyOrdering: ["storybook", "pages"],
          },
          temperature: 0.7,        // Creative but consistent
          maxOutputTokens: 8192,   // Enough for 26 pages
          thinkingConfig: {
            thinkingBudget: 0,     // Faster for production
          },
        },
      });

      if (!response.text) {
        throw new Error("Empty response from Gemini API");
      }

      // The response is already valid JSON due to structured output
      const template = JSON.parse(response.text) as StoryBookTemplate;

      console.log(`✅ StorygeneratorAIModel: Gemini API call successful`);
      return template;

    } catch (error) {
      console.error(`❌ StorygeneratorAIModel: Gemini API error:`, error);

      if (error instanceof Error) {
        throw new Error(`Gemini API failed: ${error.message}`);
      }

      throw new Error("Gemini API call failed with unknown error");
    }
  }

  /**
   * Additional validation for the generated template (optional safety check)
   */
  private validateGeneratedTemplate(template: StoryBookTemplate): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];

    try {
      // Basic validation (structured output should handle most of this)
      if (template.pages.length !== 26) {
        errors.push(`Expected 26 pages, got ${template.pages.length}`);
      }

      // Check for sequential page numbers
      const pageNumbers = template.pages.map(p => p.page);
      const expectedPages = Array.from({ length: 26 }, (_, i) => i + 1);
      const actualPages = pageNumbers.sort((a, b) => a - b);
      if (!expectedPages.every((page, index) => page === actualPages[index])) {
        errors.push("Page numbers are not sequential 1-26");
      }

      return {
        isValid: errors.length === 0,
        errors,
      };

    } catch (error) {
      return {
        isValid: false,
        errors: [`Template validation error: ${error instanceof Error ? error.message : 'Unknown error'}`],
      };
    }
  }



  /**
   * Utility method for delays in retry logic
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Update retry configuration
   */
  updateRetryConfig(config: Partial<RetryConfig>): void {
    this.retryConfig = { ...this.retryConfig, ...config };
  }

  /**
   * Generate story using OpenAI with structured outputs
   * Uses OpenAI's Responses API with JSON schema for reliable structured generation
   */
  private async generateWithOpenAI(story: string): Promise<StoryBookTemplate> {
    console.log(`🤖 StorygeneratorAIModel: Calling OpenAI API for story generation`);

    try {
      // Import OpenAI client dynamically
      const { openai } = await import('../openai-client.js');

      const systemPrompt = `${STORY_GENERATION_SYSTEM_PROMPT}

IMPORTANT REQUIREMENTS:
- Generate exactly 26 pages following the JSON structure
- Each page must have both "text" and "imagePrompt" fields
- Follow the exact schema structure provided
- Ensure page numbers are sequential from 1 to 26
- Create engaging children's storybook content`;

      // Use OpenAI's chat completions API with structured outputs
      const response = await openai.chat.completions.create({
        model: "gpt-4o-2024-08-06",
        messages: [
          {
            role: "system",
            content: systemPrompt
          },
          {
            role: "user",
            content: `Create a children's storybook from this story: ${story}`
          }
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "storybook_template",
            schema: {
              type: "object",
              properties: {
                storybook: {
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
                    }
                  },
                  required: ["title", "globalStyle"],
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
                      side: { type: "string", enum: ["left", "right"] },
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
              required: ["storybook", "pages"],
              additionalProperties: false
            },
            strict: true
          }
        },
        max_tokens: 8192,
        temperature: 0.7
      });

      // Handle response based on OpenAI's chat completions API structure
      const message = response.choices[0]?.message;

      if (!message) {
        throw new Error("No response message received from OpenAI");
      }

      if (message.refusal) {
        throw new Error(`OpenAI refused request: ${message.refusal}`);
      }

      if (message.content) {
        // Parse the structured JSON response
        const template = JSON.parse(message.content) as StoryBookTemplate;

        console.log(`✅ StorygeneratorAIModel: OpenAI API call successful`);
        return template;
      }

      throw new Error("Unexpected response format from OpenAI API");

    } catch (error) {
      console.error(`❌ StorygeneratorAIModel: OpenAI API error:`, error);

      if (error instanceof Error) {
        // Handle specific OpenAI errors
        if (error.message.includes('refusal')) {
          throw new Error(`OpenAI safety refusal: ${error.message}`);
        } else if (error.message.includes('rate_limit')) {
          throw new Error(`OpenAI rate limit exceeded. Please try again later.`);
        } else if (error.message.includes('insufficient_quota')) {
          throw new Error(`OpenAI quota exceeded. Please check your billing.`);
        }
        throw new Error(`OpenAI API failed: ${error.message}`);
      }

      throw new Error("OpenAI API call failed with unknown error");
    }
  }
}

export default StorygeneratorAIModel;
