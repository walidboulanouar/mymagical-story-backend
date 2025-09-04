"use strict";

import { createRoute } from "@hono/zod-openapi";
import { createClient } from "@supabase/supabase-js";
import type { Context } from "hono";
import { promises as fs, unlinkSync } from "node:fs";
import { prisma } from "../db/index.js";
import { PDFPageGenerator } from "../services/pdf/generatePdfPages.js";
import { EnhancedPDFGenerator } from "../services/pdf/index.js";
import { PreviewGenerator } from "../services/pdf/preview.js";

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export const createPostRoute = createRoute({
  method: "post",
  path: "/post-data/:id",
  tags: ["Data"],
  request: {
    body: {
      content: {
        "multipart/form-data": {
          schema: {
            type: "object",
            properties: {
              images: {
                type: "array",
                items: { type: "string", format: "binary" },
              },
            },
            required: ["images"],
          },
        },
      },
    },
  },
  responses: { 200: { description: "PDF generated" } }
});

export const createPostHandler = async (c: Context) => {
  console.log("hey");
  const id = c.req.param("id");
  if (!id) return c.json({ error: "Template ID is required" }, 400);

  const user = c.get("user");
  if (!user) return c.json({ error: "User not authenticated" }, 401);

  try {
    const files = await c.req.formData();
    const images = files.getAll("images") as File[];

    const subscription = await prisma.subscription.findFirst({
      where: {
        userId: user.id,
        status: "ACTIVE",
        currentPeriodEnd: { gt: new Date() },
      },
    });


    const isSubscribedAndHasQuota = subscription && subscription.digitalBooksUsed < subscription.digitalBookQuota;
    
    const isPreview = !isSubscribedAndHasQuota;

    if (subscription && !isSubscribedAndHasQuota) {
      return c.json({ error: "Subscription quota exceeded. Please upgrade your plan." }, 403);
    }
    
    const storyTemplate = await prisma.storyTemplate.findUnique({
      where: { id },
      select: { layoutJson: true, title: true },
    });
    if (!storyTemplate) return c.json({ error: "Template not found" }, 404);

    const project = await prisma.project.create({
      data: {
        userId: user.id,
        templateId: id,
        title: `${storyTemplate.title} - ${new Date().toLocaleDateString()}`,
        status: "DRAFT",
      },
    });
        

    const pdfPageGenerator = new PDFPageGenerator(
      storyTemplate,
      !isPreview,
      project.id,
      images
    );
 
    const { layout, pages } = await pdfPageGenerator.generatePages();
    const pdfGenerator = new EnhancedPDFGenerator(supabase);

    // Generate PDF without preview (faster response)
    const result = await pdfGenerator.generatePDF(layout, pages, {
      outputFormat: "print",
      generatePreviews: false,
      generateFirstPagePreview: false, // Disable immediate preview generation
      projectId: project.id,
      isContinuation: false, // Normal generation, not continuation
    });

    const pdfFileName = `projects/${project.id}/storybook.pdf`;

    // Determine correct bucket based on user subscription
    const pdfBucket = isPreview ? "storybook-pdfs" : "storybook-finals";

    const { error: pdfUploadError } = await supabase.storage
      .from(pdfBucket)
      .upload(pdfFileName, result.pdfBuffer, {
        contentType: "application/pdf",
        upsert: true,
      });
    if (pdfUploadError) return c.json({ error: "Failed to store PDF" }, 500);

    const { data: pdfSignedData, error: pdfSignedError } =
      await supabase.storage
        .from(pdfBucket)
        .createSignedUrl(pdfFileName, 60 * 60);
    if (pdfSignedError)
      return c.json({ error: "Failed to generate download link" }, 500);

    const uploadedImages = await prisma.uploadedImage.findMany({
      where: { projectId: project.id },
      select: { imageUrl: true },
    });

    const imageUrls: string[] = [];
    for (const img of uploadedImages) {
      const { data, error } = await supabase.storage
        .from("storybook-images")
        .createSignedUrl(img.imageUrl, 60 * 60);
      if (!error && data?.signedUrl) imageUrls.push(data.signedUrl);
    }

    // Update database with PDF metadata (merge with existing data)
    const existingProject = await prisma.project.findUnique({
      where: { id: project.id },
      select: { generatedPages: true },
    });

    const existingGeneratedPages = (existingProject?.generatedPages as any) || {};

    await prisma.project.update({
      where: { id: project.id },
      data: {
        generatedPages: {
          ...(existingGeneratedPages && typeof existingGeneratedPages === 'object' ? existingGeneratedPages : {}),
          pdfMetadata: {
            pdfPath: pdfFileName,
            pageCount: result.metadata.pageCount,
            fileSize: result.metadata.fileSize,
            dimensions: result.metadata.dimensions,
            generatedAt: new Date().toISOString(),
            isPreview: isPreview,
          },
        },
        updatedAt: new Date(),
      },
    });

    // Generate preview asynchronously in background
    setImmediate(async () => {
      try {
        const previewGenerator = new PreviewGenerator(supabase);

        // Get first image buffer for preview generation
        let firstImageBuffer = null;
        for (const page of pages) {
          if (page.imageBuffer) {
            firstImageBuffer = page.imageBuffer;
            break;
          }
        }

        if (firstImageBuffer) {
          const { signedUrl, filePath } = await previewGenerator.generateFirstPageWebPPreview(
            firstImageBuffer,
            project.id
          );

          // Update database with preview information (merge with existing data)
          const currentProject = await prisma.project.findUnique({
            where: { id: project.id },
            select: { generatedPages: true },
          });

          const currentGeneratedPages = (currentProject?.generatedPages as any) || {};

          await prisma.project.update({
            where: { id: project.id },
            data: {
              generatedPages: {
                ...(currentGeneratedPages && typeof currentGeneratedPages === 'object' ? currentGeneratedPages : {}),
                firstPagePreviewUrl: signedUrl,
                firstPagePreviewPath: filePath,
              },
            },
          });

          console.log(`✅ Background preview generation completed for project ${project.id}`);
        }
      } catch (error) {
        console.error(`❌ Background preview generation failed for project ${project.id}:`, error);
      }
    });

    if (!isPreview) {
      await prisma.project.update({
        where: {id: project.id},
        data: {
          status: "COMPLETED"
        }
      })
      await prisma.subscription.update({
        where: { id: subscription.id },
        data: {
          digitalBooksUsed: {
            increment: 1,
          },
        },
      });
    }

    return c.json({
      pdfBase64: result.pdfBuffer.toString("base64"),
      pdfSignedUrl: pdfSignedData.signedUrl,
      imageUrls,
      pageCount: result.metadata.pageCount,
      fileSize: result.metadata.fileSize,
      projectId: project.id,
      isPreview: isPreview,
    });
  } catch (error) {
    console.error("Storybook generation failed:", error);
    return c.json(
      {
        error: "Failed to generate storybook",
        message: error instanceof Error ? error.message : "Unknown error",
      },
      500
    );
  }
};