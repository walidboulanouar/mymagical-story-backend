// src/services/pdf/generatePdfPages.ts
import { createClient } from "@supabase/supabase-js";
import fetch from "node-fetch";
import pMap from "p-map";
import Replicate from "replicate";
import { prisma } from "../../db/index.js";
import { templateFormSchema } from "../../types/template-form-schema.js";
import type { LayoutJSON, LegacyPage, PageRenderData } from "./types.js";
import { layoutJsonSchema, legacyLayoutJsonSchema } from "./types.js";

const replicate = new Replicate({ auth: process.env.REPLICATE_API_TOKEN });
const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export class PDFPageGenerator {
  layout: LayoutJSON;
  storyTemplate: any;
  subscription: boolean;
  projectId: string;
  frontendImages?: File[];
  imageUrls: string[] = [];

  constructor(
    storyTemplate: any,
    isFullGeneration: boolean,
    projectId: string,
    frontendImages?: File[]
  ) {
    console.log("PDFPageGenerator: Starting constructor.");
    this.storyTemplate = storyTemplate;
    this.subscription = isFullGeneration;
    this.projectId = projectId;
    this.frontendImages = frontendImages;

    try {
      console.log("Data being validated:", JSON.stringify(storyTemplate.layoutJson, null, 2));
      this.layout = this.convertLayout(storyTemplate.layoutJson);
      console.log("PDFPageGenerator: Data successfully converted.");
    } catch (error) {
      console.error("PDFPageGenerator: Failed to initialize. Layout conversion failed.", error);
      throw error; // Re-throw to be caught by the main handler
    }
  }

   private convertLayout(inputLayout: any): LayoutJSON {
    // Attempt 1: Try to parse as the primary, modern layout (layoutJsonSchema)
    try {
      console.log("Attempting to parse as modern LayoutJSON...");
      const parsedLayout = layoutJsonSchema.parse(inputLayout);
      console.log("Success! Parsed as modern LayoutJSON.");
      return parsedLayout;
    } catch (e) {
      console.log("Failed to parse as modern LayoutJSON. Moving to next attempt.");
    }

    // Attempt 2: Try to parse as the frontend templateFormSchema and convert it
    try {
      console.log("Attempting to parse as templateFormSchema...");

      // Handle both direct format and storybook-wrapped format
      let templateLayout;
      if (inputLayout.storybook && inputLayout.pages) {
        // AI-generated format with storybook wrapper
        console.log("Detected storybook wrapper format, extracting data...");
        templateLayout = templateFormSchema.parse({
          title: inputLayout.storybook.title,
          globalStyle: inputLayout.storybook.globalStyle,
          pages: inputLayout.pages
        });
      } else {
        // Direct templateFormSchema format
        templateLayout = templateFormSchema.parse(inputLayout);
      }

      console.log("Success! Parsed as templateFormSchema. Converting...");
      return {
        title: templateLayout.title,
        subtitle: undefined,
        pages: templateLayout.pages.map((page, index) => {
          // Odd pages (1, 3, 5...) = image type, Even pages (0, 2, 4...) = text type
          const isOddPage = (index + 1) % 2 === 1; // +1 because index starts at 0

          if (isOddPage) {
            // Odd pages: image type
            return {
              type: "image" as const,
              content: page.imagePrompt || page.text || "Image generation prompt missing.",
              linkToPrevious: false,
              style: {
                fit: "cover" as const,
                position: { x: 0, y: 0 },
                size: {},
              },
            };
          } else {
            // Even pages: text type
            return {
              type: "text" as const,
              content: page.text || page.imagePrompt || "Page content missing.",
              linkToPrevious: false,
              style: {
                              fontSize: 26,
              fontFamily: "Crimson-Text",
              color: "#000000",
              alignment: "left" as const,
              margin: { top: 50, bottom: 50, left: 50, right: 50 },
              },
            };
          }
        }),
        settings: {
          pageSize: { width: 595.28, height: 841.89 },
          bleed: 9,
          colorProfile: "CMYK" as const,
          resolution: 300,
        },
      };
    } catch (e) {
      console.log("Failed to parse as templateFormSchema. Moving to next attempt.", e);
    }

    // Attempt 3: Fallback to the original legacyLayoutJsonSchema
    try {
      console.log("Attempting to parse as legacyLayoutJsonSchema...");
      const legacyLayout = legacyLayoutJsonSchema.parse(inputLayout);
      console.log("Success! Parsed as legacyLayoutJsonSchema. Converting...");
      return this.convertLegacyLayout(legacyLayout);
    } catch (e) {
      console.error("Failed to parse as any known schema. Throwing error.");
      throw new Error("Invalid story template data. It does not match any known schema.");
    }
  }
  
  private convertLegacyLayout(legacyLayout: any): LayoutJSON {
    console.log("Converting legacy layout...");
    return {
      title: legacyLayout.title,
      subtitle: undefined,
      pages: legacyLayout.pages.map((page: LegacyPage) => {
        if (page.type === "text") {
          return {
            type: "text" as const,
            content: page.content,
            linkToPrevious: page.linkToPrevious,
            style: {
              fontSize: 26,
              fontFamily: "Crimson-Text",
              color: "#000000",
              alignment: "left" as const,
              margin: { top: 50, bottom: 50, left: 50, right: 50 },
            },
          };
        } else {
          return {
            type: "image" as const,
            content: page.content,
            linkToPrevious: page.linkToPrevious,
            style: {
              fit: "cover" as const,
              position: { x: 0, y: 0 },
              size: {},
            },
          };
        }
      }),
      settings: {
        pageSize: { width: 595.28, height: 841.89 },
        bleed: 9,
        colorProfile: "CMYK" as const,
        resolution: 300,
      },
    };
  }
  
  private async prepareImageUrls(): Promise<void> {
    if (this.frontendImages?.length) {
      for (let i = 0; i < this.frontendImages.length; i++) {
        const file = this.frontendImages[i];
        const filePath = `projects/${this.projectId}/image_${Date.now()}_${i}.png`;

        const { error: uploadError } = await supabase.storage
          .from("storybook-images")
          .upload(filePath, file, { upsert: true });
        if (uploadError) throw uploadError;

        await prisma.uploadedImage.create({
          data: { projectId: this.projectId, imageUrl: filePath },
        });
      }
    }

    const storedImages = await prisma.uploadedImage.findMany({
      where: { projectId: this.projectId },
      select: { imageUrl: true },
    });

    const urls: string[] = [];
    for (const img of storedImages) {
      try {
        const { data, error } = await supabase.storage
          .from("storybook-images")
          .createSignedUrl(img.imageUrl, 60 * 60);
        if (!error && data?.signedUrl) urls.push(data.signedUrl);
      } catch {
      }
    }
    this.imageUrls = urls;
  }

  async generatePages(
    pagesAlreadyGenerated: number = 0
  ): Promise<{ layout: LayoutJSON; pages: PageRenderData[] }> {
    await this.prepareImageUrls();

    let pagesToProcess = [...this.layout.pages];

    if (!this.subscription && pagesAlreadyGenerated === 0) {
      pagesToProcess = pagesToProcess.slice(0, 3);
    } else if (pagesAlreadyGenerated > 0) {
      pagesToProcess = pagesToProcess.slice(pagesAlreadyGenerated);
    }
    
    if (pagesToProcess.length === 0) {
        return { layout: this.layout, pages: [] };
    }

    const allPages: PageRenderData[] = [];
    const imagePages = pagesToProcess
      .map((page, idx) => ({ page, idx: idx + pagesAlreadyGenerated }))
      .filter((p) => p.page.type === "image" && p.page.content);

    // Define retry parameters
    const maxRetries = 3;
    const retryDelayMs = 1000;

    const imageResults = await pMap(
      imagePages,
      async ({ page, idx }) => {
        for (let i = 0; i < maxRetries; i++) {
          try {
            // Special handling for first image (cover page)
            const isFirstImage = idx === 0;
            const prompt = isFirstImage
              ? `This is a cover page for story book for children. This is the title "${this.layout.title}" and the main character is attached as image.
                        Theme in json: ${this.storyTemplate.layoutJson.globalStyle} Page Description: ${page.content}
                        Please create a beautiful cover image that incorporates the title "${this.layout.title}" prominently on the image itself, using the story's theme and style.
                        The title should be clearly visible and beautifully integrated into the cover design.
                        !!IMPORTANT THE IMAGE SHOULD BE IN 3:4`
              : `This is for kids storybook, and this is an image illustration for the text, you should use this the story theme and style and also use description of the image to generate the image, an image is attached to it so you should me the kid the main character of the stroy
                        Theme in json: ${this.storyTemplate.layoutJson.globalStyle} Page Description: ${page.content}
                        !!IMPORTANT THE IMAGE SHOULD BE IN 3:4`;

            const input = {
              prompt,
              image_input: this.imageUrls,
              output_format: "png",
              aspect_ratio: "3:4",
            };
            const output = await replicate.run("google/nano-banana", {
              input,
            });
            const imageUrl = Array.isArray(output) ? output[0] : output;
            const res = await fetch(imageUrl);
            const imgBuffer = Buffer.from(await res.arrayBuffer());

            // Success! Return the buffer directly (no file I/O)
            console.log("the file being sent to the pdf to be generated: ",{ imageBuffer: imgBuffer, style: page.style, idx })
            return { imageBuffer: imgBuffer, style: page.style, idx };
          } catch (error) {
            console.error(
              `Attempt ${i + 1} failed for image generation for "${page.content}".`,
              error
            );

            // If this is the last attempt, return the error placeholder
            if (i === maxRetries - 1) {
              return {
                text: "Image generation failed",
                style: {
                  fontSize: 18,
                  fontFamily: "Helvetica",
                  color: "#666666",
                  alignment: "center" as const,
                  margin: { top: 50, bottom: 50, left: 50, right: 50 },
                },
                idx,
              };
            }
            
            // Wait before the next attempt
            await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
          }
        }
        // This part should technically be unreachable, but it's good practice to have a fallback
        return { text: "Image generation failed", idx };
      },
      { concurrency: 10 }
    );

    let imageCounter = 0;
    for (const page of pagesToProcess) {
      if (page.type === "text") {
        allPages.push({ text: page.content, style: page.style });
      } else if (page.type === "image") {
        const currentImageResult = imageResults.find(res => res.idx === (pagesToProcess.indexOf(page) + pagesAlreadyGenerated));
        if (currentImageResult && currentImageResult.imageBuffer) {
            allPages.push({ imageBuffer: currentImageResult.imageBuffer, style: currentImageResult.style });
            imageCounter++;
        } else {
            allPages.push({
                text: "Image generation failed",
                style: {
                    fontSize: 18,
                    fontFamily: "Helvetica",
                    color: "#666666",
                    alignment: "center" as const,
                    margin: { top: 50, bottom: 50, left: 50, right: 50 },
                },
            });
        }
      }
    }

    return { layout: this.layout, pages: allPages };
  }
}