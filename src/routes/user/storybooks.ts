import { createRoute } from "@hono/zod-openapi";
import { createClient } from "@supabase/supabase-js";
import type { Context } from "hono";
import { z } from "zod";
import { prisma } from "../../db/index.js";

// Initialize Supabase client
const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// Response schema including isSubscribed
const userStorybooksResponseSchema = z.object({
  message: z.string(),
  data: z.object({
    user: z.object({
      id: z.string(),
      name: z.string().nullable(),
      email: z.string(),
      role: z.enum(["ADMIN", "USER"]),
      avatarUrl: z.string().nullable(),
      createdAt: z.string(),
      updatedAt: z.string(),
      isSubscribed: z.boolean(),
    }),
    storybooks: z.array(
      z.object({
        id: z.string(),
        title: z.string().nullable(),
        status: z.enum(["DRAFT", "COMPLETED", "PURCHASED"]),
        createdAt: z.string(),
        updatedAt: z.string(),
        template: z.object({
          id: z.string(),
          title: z.string(),
          coverImageUrl: z.string(),
        }),
        previewUrl: z.string().nullable(),
      })
    ),
  }),
});

// DELETE single storybook route
export const deleteUserStorybookRoute = createRoute({
  method: "delete",
  path: "/user/storybooks/{id}",
  tags: ["User"],
  request: {
    params: z.object({
      id: z.string().openapi({
        param: {
          name: "id",
          in: "path",
        },
        example: "clxvh53j70000j5816v6a6q9f",
      }),
    }),
  },
  responses: {
    200: {
      description: "Storybook deleted successfully",
      content: {
        "application/json": {
          schema: z.object({
            message: z.string().openapi({ example: "Storybook deleted successfully" }),
            id: z.string().openapi({ example: "clxvh53j70000j5816v6a6q9f" }),
          }),
        },
      },
    },
    401: { description: "Unauthorized" },
    403: { description: "Forbidden - not owner" },
    404: { description: "Storybook not found" },
    500: { description: "Internal server error" },
  },
});

// DELETE multiple storybooks route
export const deleteManyUserStorybooksRoute = createRoute({
  method: "delete",
  path: "/user/storybooks/batch",
  tags: ["User"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z.object({
            ids: z.array(z.string()).min(1).openapi({
              example: ["clxvh53j70000j5816v6a6q9f", "clxvh53j70001j581d4e0b0x4"],
              description: "Array of storybook IDs to delete",
            }),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: "Multiple storybooks deleted successfully",
      content: {
        "application/json": {
          schema: z.object({
            message: z.string().openapi({ example: "Successfully deleted 2 storybooks" }),
            count: z.number().openapi({ example: 2 }),
          }),
        },
      },
    },
    401: { description: "Unauthorized" },
    500: { description: "Internal server error" },
  },
});

export const getUserStorybooksRoute = createRoute({
  method: "get",
  path: "/user/storybooks",
  tags: ["User"],
  responses: {
    200: {
      description: "User storybooks fetched successfully",
      content: {
        "application/json": {
          schema: userStorybooksResponseSchema,
        },
      },
    },
    401: { description: "Unauthorized" },
    500: { description: "Internal server error" },
  },
});

export const getUserStorybooksHandler = async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    // Fetch user details
    const userDetails = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatarUrl: true,
        createdAt: true,
        updatedAt: true,
        subscriptions: {
          where: {
            status: "ACTIVE",
            currentPeriodEnd: { gt: new Date() },
          },
          select: { id: true },
        },
      },
    });

    if (!userDetails) return c.json({ error: "User not found" }, 404);

    // Determine if user has an active subscription
    const isSubscribed = userDetails.subscriptions.length > 0;

    // Fetch user's projects/storybooks with template and generatedPages
    const projects = await prisma.project.findMany({
      where: { userId: user.id },
      include: {
        template: {
          select: {
            id: true,
            title: true,
            coverImageUrl: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    
    // Process each project to get a signed URL for the preview image
    const processedProjects = await Promise.all(
      projects.map(async (project) => {
        let previewUrl: string | null = null;
        
        // Check if generatedPages and the preview path exist
        if (project.generatedPages && typeof project.generatedPages === 'object' && 'firstPagePreviewPath' in project.generatedPages) {
          const previewPath = (project.generatedPages as any).firstPagePreviewPath;
          
          if (previewPath) {
            try {
              // Generate a new signed URL
              const { data, error } = await supabase.storage
                .from("storybook-previews")
                .createSignedUrl(previewPath, 60 * 60); // URL valid for 1 hour

              if (error) {
                console.error(`Error generating signed URL for ${previewPath}:`, error);
              } else if (data?.signedUrl) {
                previewUrl = data.signedUrl;
              }
            } catch (urlError) {
              console.error(`Unexpected error generating signed URL for ${previewPath}:`, urlError);
            }
          }
        }

        return {
          id: project.id,
          title: project.title,
          status: project.status,
          createdAt: project.createdAt.toISOString(),
          updatedAt: project.updatedAt.toISOString(),
          template: project.template,
          previewUrl: previewUrl,
        };
      })
    );

    const response = {
      message: "User storybooks fetched successfully",
      data: {
        user: {
          ...userDetails,
          createdAt: userDetails.createdAt.toISOString(),
          updatedAt: userDetails.updatedAt.toISOString(),
          isSubscribed,
        },
        storybooks: processedProjects,
      },
    };

    return c.json(response);
  } catch (error) {
    console.error("Error fetching user storybooks:", error);
    return c.json(
      {
        error: "Internal server error",
        message: "Failed to fetch user storybooks",
      },
      500
    );
  }
};

// DELETE single storybook handler
export const deleteUserStorybookHandler = async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    const { id } = c.req.param();
    const validatedParam = z.object({ id: z.string() }).parse({ id });

    // Verify ownership - user can only delete their own storybooks
    const storybook = await prisma.project.findFirst({
      where: {
        id: validatedParam.id,
        userId: user.id,
      },
      include: {
        uploadedImages: true,
      },
    });

    if (!storybook) {
      return c.json({
        error: "Storybook not found or unauthorized",
        message: "You can only delete your own storybooks"
      }, 403);
    }

    // Clean up Supabase storage files
    await cleanupStorybookFiles(storybook);

    // Delete the project (cascade will handle related records)
    await prisma.project.delete({
      where: { id: validatedParam.id },
    });

    return c.json({
      message: "Storybook deleted successfully",
      id: validatedParam.id
    }, 200);

  } catch (error) {
    console.error("Error deleting user storybook:", error);
    return c.json(
      {
        error: "Internal server error",
        message: "Failed to delete storybook",
      },
      500
    );
  }
};

// DELETE multiple storybooks handler
export const deleteManyUserStorybooksHandler = async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    const body = await c.req.json();
    const validatedBody = z.object({
      ids: z.array(z.string()).min(1)
    }).parse(body);

    // Verify ownership - user can only delete their own storybooks
    const storybooks = await prisma.project.findMany({
      where: {
        id: { in: validatedBody.ids },
        userId: user.id,
      },
      include: {
        uploadedImages: true,
      },
    });

    // Check if all requested storybooks belong to the user
    if (storybooks.length !== validatedBody.ids.length) {
      return c.json({
        error: "Unauthorized",
        message: "You can only delete your own storybooks"
      }, 403);
    }

    // Clean up Supabase storage files for all storybooks
    for (const storybook of storybooks) {
      await cleanupStorybookFiles(storybook);
    }

    // Delete all projects (cascade will handle related records)
    const deleteResult = await prisma.project.deleteMany({
      where: {
        id: { in: validatedBody.ids },
        userId: user.id,
      },
    });

    return c.json({
      message: `Successfully deleted ${deleteResult.count} storybook${deleteResult.count > 1 ? 's' : ''}`,
      count: deleteResult.count,
    }, 200);

  } catch (error) {
    console.error("Error deleting multiple user storybooks:", error);
    return c.json(
      {
        error: "Internal server error",
        message: "Failed to delete storybooks",
      },
      500
    );
  }
};

// Helper function to clean up Supabase storage files
async function cleanupStorybookFiles(storybook: any) {
  try {
    console.log(`Starting cleanup for storybook ${storybook.id} with status: ${storybook.status}`);

    // Step 1: Clean up generated pages files from storage
    if (storybook.generatedPages && typeof storybook.generatedPages === 'object') {
      const generatedPages = storybook.generatedPages as any;

      // Determine PDF bucket based on project status
      const pdfBucket = (storybook.status === "DRAFT") ? "storybook-pdfs" : "storybook-finals";
      console.log(`Using PDF bucket: ${pdfBucket} for status: ${storybook.status}`);

      // Clean up PDF file from appropriate bucket
      if (generatedPages.pdfMetadata?.pdfPath) {
        try {
          console.log(`Cleaning up PDF file: ${generatedPages.pdfMetadata.pdfPath} from bucket: ${pdfBucket}`);
          await supabase.storage
            .from(pdfBucket)
            .remove([generatedPages.pdfMetadata.pdfPath]);
          console.log(`Successfully cleaned up PDF file from ${pdfBucket}`);
        } catch (pdfError) {
          console.error(`Error cleaning up PDF file from ${pdfBucket}:`, pdfError);
          // Continue with other cleanup even if PDF cleanup fails
        }
      }

      // Clean up preview images
      if (generatedPages.firstPagePreviewPath) {
        try {
          console.log(`Cleaning up preview image: ${generatedPages.firstPagePreviewPath}`);
          await supabase.storage
            .from("storybook-previews")
            .remove([generatedPages.firstPagePreviewPath]);
          console.log(`Successfully cleaned up preview image`);
        } catch (previewError) {
          console.error(`Error cleaning up preview image:`, previewError);
          // Continue with other cleanup
        }
      }

      // Clean up other generated files (if any)
      if (generatedPages.pages && Array.isArray(generatedPages.pages)) {
        const filePaths: string[] = [];
        for (const page of generatedPages.pages) {
          if (page.imagePath) filePaths.push(page.imagePath);
          if (page.previewPath) filePaths.push(page.previewPath);
        }

        if (filePaths.length > 0) {
          try {
            console.log(`Cleaning up ${filePaths.length} generated page files`);
            await supabase.storage
              .from("storybook-previews")
              .remove(filePaths);
            console.log(`Successfully cleaned up generated page files`);
          } catch (pagesError) {
            console.error(`Error cleaning up generated page files:`, pagesError);
            // Continue with other cleanup
          }
        }
      }
    }

    // Step 2: Clean up uploaded images from storage
    if (storybook.uploadedImages && storybook.uploadedImages.length > 0) {
      const imagePaths = storybook.uploadedImages.map((img: any) => img.imageUrl);
      if (imagePaths.length > 0) {
        try {
          console.log(`Cleaning up ${imagePaths.length} uploaded images`);
          await supabase.storage
            .from("uploaded-images")
            .remove(imagePaths);
          console.log(`Successfully cleaned up uploaded images`);
        } catch (imageError) {
          console.error(`Error cleaning up uploaded images:`, imageError);
          // Continue with database cleanup even if storage cleanup fails
        }
      }
    }

    // Step 3: Clean up database records (CRITICAL FIX)
    console.log(`Cleaning up database records for project ${storybook.id}`);
    try {
      const deletedImages = await prisma.uploadedImage.deleteMany({
        where: { projectId: storybook.id }
      });
      console.log(`Successfully deleted ${deletedImages.count} UploadedImage records`);
    } catch (dbError) {
      console.error(`CRITICAL: Failed to delete UploadedImage records for project ${storybook.id}:`, dbError);
      // This is a critical error that should prevent project deletion
      throw new Error(`Database cleanup failed: ${dbError.message}`);
    }

    console.log(`Successfully completed cleanup for storybook ${storybook.id}`);

  } catch (cleanupError) {
    console.error(`Error cleaning up files for storybook ${storybook.id}:`, cleanupError);
    // For database cleanup errors, we should throw to prevent orphaned records
    if (cleanupError.message?.includes('Database cleanup failed')) {
      throw cleanupError;
    }
    // For storage cleanup errors, we still want to delete the database record
    // even if file cleanup fails (to avoid orphaned database records)
  }
};