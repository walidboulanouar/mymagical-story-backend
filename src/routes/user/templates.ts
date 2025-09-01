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

// Response schema for user templates
const userTemplateSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  coverImageUrl: z.string(),
  layoutJson: z.any(),
  previewPages: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
  creatorId: z.string().nullable(),
  isSystem: z.boolean(),
  usageCount: z.number(),
});

const getUserTemplatesResponseSchema = z.object({
  message: z.string(),
  data: z.array(userTemplateSchema),
});

// GET user templates route
export const getUserTemplatesRoute = createRoute({
  method: "get",
  path: "/user/templates",
  tags: ["User"],
  responses: {
    200: {
      description: "User templates fetched successfully",
      content: {
        "application/json": {
          schema: getUserTemplatesResponseSchema,
        },
      },
    },
    401: { description: "Unauthorized" },
    500: { description: "Internal server error" },
  },
});

// DELETE single user template route
export const deleteUserTemplateRoute = createRoute({
  method: "delete",
  path: "/user/templates/{id}",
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
      description: "Template deleted successfully",
      content: {
        "application/json": {
          schema: z.object({
            message: z.string().openapi({ example: "Template deleted successfully" }),
            id: z.string().openapi({ example: "clxvh53j70000j5816v6a6q9f" }),
          }),
        },
      },
    },
    401: { description: "Unauthorized" },
    403: { description: "Forbidden - not owner or system template" },
    404: { description: "Template not found" },
    409: { description: "Template in use by projects" },
    500: { description: "Internal server error" },
  },
});

// DELETE multiple user templates route
export const deleteManyUserTemplatesRoute = createRoute({
  method: "delete",
  path: "/user/templates/batch",
  tags: ["User"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: z.object({
            ids: z.array(z.string()).min(1).openapi({
              example: ["clxvh53j70000j5816v6a6q9f", "clxvh53j70001j581d4e0b0x4"],
              description: "Array of template IDs to delete",
            }),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: "Multiple templates deleted successfully",
      content: {
        "application/json": {
          schema: z.object({
            message: z.string().openapi({ example: "Successfully deleted 2 templates" }),
            count: z.number().openapi({ example: 2 }),
          }),
        },
      },
    },
    401: { description: "Unauthorized" },
    500: { description: "Internal server error" },
  },
});

// GET user templates handler
export const getUserTemplatesHandler = async (c: Context) => {
  console.log("hellow")
  try {
    console.log("🔍 Debug: Checking user authentication");
    const user = c.get("user");
    console.log("🔍 Debug: User object:", user);

    // Debug: Check what templates exist in the database
    const allTemplates = await prisma.storyTemplate.findMany({
      select: { id: true, title: true, creatorId: true, isSystem: true },
      orderBy: { createdAt: 'desc' },
      take: 10
    });
    console.log('📊 All templates in DB:', allTemplates);

    const systemTemplatesCount = await prisma.storyTemplate.count({
      where: { isSystem: true }
    });
    console.log(`📊 Total system templates in DB: ${systemTemplatesCount}`);

    if (!user) {
      console.log("❌ Debug: No user found, returning 401");
      return c.json({ error: "Unauthorized" }, 401);
    }

    console.log("🔍 Debug: Fetching templates for user:", user.id);

    // Fetch BOTH user templates AND system templates
    const [userTemplates, systemTemplates] = await Promise.all([
      // 1. User's own templates (excluding system templates they might have created)
      prisma.storyTemplate.findMany({
        where: {
          creatorId: user.id,
          isSystem: false, // Only user-created templates
        },
        include: {
          _count: {
            select: {
              projects: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),

      // 2. System templates (available to all users)
      prisma.storyTemplate.findMany({
        where: {
          isSystem: true, // Only system templates
        },
        include: {
          _count: {
            select: {
              projects: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    // Combine both arrays
    const templates = [...userTemplates, ...systemTemplates];

    console.log(`📊 Found ${userTemplates.length} user templates and ${systemTemplates.length} system templates`);
    console.log('🔍 User templates IDs:', userTemplates.map(t => ({ id: t.id, creatorId: t.creatorId, isSystem: t.isSystem })));
    console.log('🔍 System templates IDs:', systemTemplates.map(t => ({ id: t.id, creatorId: t.creatorId, isSystem: t.isSystem })));

    console.log("🔍 Debug: Total combined templates:", templates.length);

    // Transform data to include usage count
    const transformedTemplates = templates.map((template) => ({
      id: template.id,
      title: template.title,
      description: template.description,
      coverImageUrl: template.coverImageUrl,
      layoutJson: template.layoutJson,
      previewPages: template.previewPages,
      createdAt: template.createdAt.toISOString(),
      updatedAt: template.updatedAt.toISOString(),
      creatorId: template.creatorId,
      isSystem: template.isSystem,
      usageCount: template._count.projects,
    }));

    console.log("🔍 Debug: Returning success response with", transformedTemplates.length, "templates");
    return c.json({
      message: "User templates fetched successfully",
      data: transformedTemplates,
    }, 200);

  } catch (error) {
    console.error("❌ Debug: Error in handler:", error);
    return c.json(
      {
        error: "Internal server error",
        message: "Failed to fetch user templates",
      },
      500
    );
  }
};

// DELETE single user template handler
export const deleteUserTemplateHandler = async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    const { id } = c.req.param();
    const validatedParam = z.object({ id: z.string() }).parse({ id });

    // Verify ownership and check if it's a user template
    const template = await prisma.storyTemplate.findFirst({
      where: {
        id: validatedParam.id,
        creatorId: user.id,
        isSystem: false, // Only allow deletion of user-created templates
      },
      include: {
        _count: {
          select: {
            projects: true, // Check if template is in use
          },
        },
      },
    });

    if (!template) {
      return c.json({
        error: "Template not found or unauthorized",
        message: "You can only delete your own templates"
      }, 403);
    }

    // Check if template is being used by any projects
    if (template._count.projects > 0) {
      return c.json({
        error: "Template in use",
        message: `Cannot delete template. It is being used by ${template._count.projects} project${template._count.projects > 1 ? 's' : ''}.`
      }, 409);
    }

    // Clean up Supabase storage files
    await cleanupTemplateFiles(template);

    // Delete the template
    await prisma.storyTemplate.delete({
      where: { id: validatedParam.id },
    });

    return c.json({
      message: "Template deleted successfully",
      id: validatedParam.id
    }, 200);

  } catch (error) {
    console.error("Error deleting user template:", error);
    return c.json(
      {
        error: "Internal server error",
        message: "Failed to delete template",
      },
      500
    );
  }
};

// DELETE multiple user templates handler
export const deleteManyUserTemplatesHandler = async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    const body = await c.req.json();
    const validatedBody = z.object({
      ids: z.array(z.string()).min(1)
    }).parse(body);

    // Verify ownership - user can only delete their own templates
    const templates = await prisma.storyTemplate.findMany({
      where: {
        id: { in: validatedBody.ids },
        creatorId: user.id,
        isSystem: false, // Only user-created templates
      },
      include: {
        _count: {
          select: {
            projects: true, // Check usage
          },
        },
      },
    });

    // Check if all requested templates belong to the user and are not system templates
    if (templates.length !== validatedBody.ids.length) {
      return c.json({
        error: "Unauthorized",
        message: "You can only delete your own templates"
      }, 403);
    }

    // Check if any templates are in use
    const templatesInUse = templates.filter(t => t._count.projects > 0);
    if (templatesInUse.length > 0) {
      const totalProjects = templatesInUse.reduce((sum, t) => sum + t._count.projects, 0);
      return c.json({
        error: "Templates in use",
        message: `${templatesInUse.length} template${templatesInUse.length > 1 ? 's' : ''} cannot be deleted as they are being used by ${totalProjects} project${totalProjects > 1 ? 's' : ''}.`
      }, 409);
    }

    // Clean up Supabase storage files for all templates
    for (const template of templates) {
      await cleanupTemplateFiles(template);
    }

    // Delete all templates
    const deleteResult = await prisma.storyTemplate.deleteMany({
      where: {
        id: { in: validatedBody.ids },
        creatorId: user.id,
        isSystem: false,
      },
    });

    return c.json({
      message: `Successfully deleted ${deleteResult.count} template${deleteResult.count > 1 ? 's' : ''}`,
      count: deleteResult.count,
    }, 200);

  } catch (error) {
    console.error("Error deleting multiple user templates:", error);
    return c.json(
      {
        error: "Internal server error",
        message: "Failed to delete templates",
      },
      500
    );
  }
};

// Test endpoint for debugging authentication
export const testAuthRoute = createRoute({
  method: "get",
  path: "/user/templates/test-auth",
  tags: ["User"],
  responses: {
    200: {
      description: "Authentication test successful",
      content: {
        "application/json": {
          schema: z.object({
            message: z.string(),
            userId: z.string(),
            authenticated: z.boolean(),
          }),
        },
      },
    },
    401: { description: "Unauthorized" },
  },
});

export const testAuthHandler = async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    return c.json({
      message: "Authentication successful",
      userId: user.id,
      authenticated: true,
    }, 200);
  } catch (error) {
    console.error("Auth test error:", error);
    return c.json({ error: "Auth test failed" }, 500);
  }
};

// Helper function to clean up Supabase storage files for templates
async function cleanupTemplateFiles(template: any) {
  try {
    // Templates may have cover images and other assets
    // Clean up cover image if it exists
    if (template.coverImageUrl) {
      // Extract filename from URL if it's a Supabase storage URL
      try {
        const url = new URL(template.coverImageUrl);
        if (url.hostname.includes('supabase')) {
          // This is a Supabase storage URL, extract the path
          const pathParts = url.pathname.split('/');
          const bucket = pathParts[1]; // e.g., 'template-covers'
          const fileName = pathParts.slice(2).join('/'); // e.g., 'templates/cover.jpg'

          if (bucket && fileName) {
            await supabase.storage
              .from(bucket)
              .remove([fileName]);
          }
        }
      } catch (urlError) {
        console.error(`Error parsing template cover URL for cleanup: ${template.coverImageUrl}`, urlError);
      }
    }

    // Additional cleanup for layoutJson assets could be added here
    // if templates contain references to other uploaded files

  } catch (cleanupError) {
    console.error(`Error cleaning up files for template ${template.id}:`, cleanupError);
    // Don't throw error here - we still want to delete the database record
    // even if file cleanup fails
  }
}
