// src/routes/project/pdf.ts
import { createRoute } from "@hono/zod-openapi";
import { createClient } from "@supabase/supabase-js";
import type { Context } from "hono";
import { z } from "zod";
import { prisma } from "../db/index.js";

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const paramsSchema = z.object({
  projectId: z.string(),
});

export const getProjectPdfRoute = createRoute({
  method: "get",
  path: "/project/:projectId/pdf",
  tags: ["Project"],
  request: {
    params: paramsSchema,
  },
  responses: {
    200: { description: "Returns the signed URL for a project's PDF." },
    401: { description: "User not authenticated." },
    404: { description: "Project or PDF not found." },
    500: { description: "Internal server error." },
  },
});

export const getProjectPdfHandler = async (c: Context) => {
  const { projectId } = paramsSchema.parse({
    projectId: c.req.param("projectId"),
  });
  const user = c.get("user");

  if (!user) {
    return c.json({ error: "User not authenticated" }, 401);
  }

  // Debug: Check available buckets
  const { data: buckets, error: bucketsError } = await supabase.storage.listBuckets();
  console.log("Available buckets:", {
    buckets: buckets?.map(b => ({ name: b.name, public: b.public })),
    bucketsError
  });

  try {
    const project = await prisma.project.findUnique({
      where: { id: projectId, userId: user.id },
      select: {
        status: true,
        generatedPages: true,
      },
    });
    console.log("the project:",project?.generatedPages)
    if (!project) {
      return c.json({ error: "Project not found or unauthorized access" }, 404);
    }

    if (!["DRAFT", "COMPLETED", "PURCHASED"].includes(project.status)) {
      return c.json({ error: "PDF not available for viewing yet" }, 404);
    }

    const generatedPages = project.generatedPages as any;
    const finalPdfPath = generatedPages?.pdfMetadata?.pdfPath;
    console.log("finalPdfPath:", finalPdfPath)
    if (!finalPdfPath) {
      return c.json({ error: "PDF path not found in project metadata" }, 404);
    }

    let bucket = "";
    if (project.status === "DRAFT") {
      bucket = "storybook-pdfs";
    } else {
      bucket = "storybook-finals";
    }

    // First, check if the file exists in the bucket
    const { data: fileExists, error: fileCheckError } = await supabase.storage
      .from(bucket)
      .list(finalPdfPath.split('/').slice(0, -1).join('/'), {
        limit: 100,
        search: finalPdfPath.split('/').pop()
      });

    console.log("File check result:", {
      bucket,
      finalPdfPath,
      fileExists,
      fileCheckError,
      fileList: fileExists?.map(f => f.name)
    });

    if (fileCheckError) {
      console.error("File existence check failed:", fileCheckError);
      return c.json({
        error: "File check failed",
        details: fileCheckError.message,
        bucket,
        path: finalPdfPath
      }, 500);
    }

    const fileFound = fileExists?.some(file => file.name === finalPdfPath.split('/').pop());
    if (!fileFound) {
      console.error("File not found in bucket:", {
        bucket,
        finalPdfPath,
        availableFiles: fileExists?.map(f => f.name)
      });
      return c.json({
        error: "PDF file not found in storage",
        bucket,
        path: finalPdfPath,
        availableFiles: fileExists?.map(f => f.name)
      }, 404);
    }

    const { data: signedUrlData, error: signedUrlError } =
      await supabase.storage
        .from(bucket)
        .createSignedUrl(finalPdfPath, 60 * 60 * 24 * 7); // 7 days for optimal caching

    console.log("Signed URL generation result:", {
      signedUrlData,
      signedUrlError,
      signedUrlErrorKeys: signedUrlError ? Object.keys(signedUrlError) : null,
      signedUrlErrorString: signedUrlError ? JSON.stringify(signedUrlError) : null
    });

    if (signedUrlError || !signedUrlData?.signedUrl) {
      console.error("Failed to generate signed URL:", {
        error: signedUrlError,
        errorMessage: signedUrlError?.message,
        errorDetails: signedUrlError ? Object.keys(signedUrlError) : 'No error keys',
        bucket,
        path: finalPdfPath
      });
      return c.json({
        error: "Failed to generate PDF link",
        details: signedUrlError?.message || "Unknown error",
        bucket,
        path: finalPdfPath
      }, 500);
    }

    return c.json({
      success: true,
      downloadUrl: signedUrlData.signedUrl,
      isPreview: project.status === "DRAFT",
    }, {
      headers: {
        'Cache-Control': 'public, max-age=604800', // 7 days browser cache
        'ETag': `"${finalPdfPath}"` // Enable conditional requests
      }
    });
  } catch (error: any) {
    console.error("Failed to get project PDF:", error);
    return c.json({ error: "Internal server error" }, 500);
  }
};
