import { createRoute } from "@hono/zod-openapi";
import type { Context } from "hono";
import { z } from "zod";
import { prisma } from "../../db/index.js";

// User projects response schema
const userProjectsResponseSchema = z.object({
  message: z.string(),
  data: z.object({
    total: z.number(),
    active: z.number(),
    completed: z.number(),
    recent: z.array(
      z.object({
        id: z.string(),
        title: z.string().nullable(),
        status: z.string(),
        updatedAt: z.string(),
        thumbnailUrl: z.string().nullable(),
      })
    ),
  }),
});

// GET user projects route
export const getUserProjectsRoute = createRoute({
  method: "get",
  path: "/user/projects",
  tags: ["User"],
  responses: {
    200: {
      description: "User projects fetched successfully",
      content: {
        "application/json": {
          schema: userProjectsResponseSchema,
        },
      },
    },
    401: { description: "Unauthorized" },
    500: { description: "Internal server error" },
  },
});

export const getUserProjectsHandler = async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    // Fetch user's projects
    const projects = await prisma.project.findMany({
      where: { userId: user.id },
      select: {
        id: true,
        title: true,
        status: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: "desc" },
    });

    // Calculate project statistics
    const total = projects.length;
    const active = projects.filter(p => p.status === "DRAFT").length;
    const completed = projects.filter(p => p.status === "COMPLETED" || p.status === "PURCHASED").length;

    // Get recent projects (last 5)
    const recent = projects.slice(0, 5).map(project => ({
      id: project.id,
      title: project.title,
      status: project.status,
      updatedAt: project.updatedAt.toISOString(),
      thumbnailUrl: null, // We'll add this later if needed
    }));

    const response = {
      message: "User projects fetched successfully",
      data: {
        total,
        active,
        completed,
        recent,
      },
    };

    return c.json(response);
  } catch (error) {
    console.error("Error fetching user projects:", error);
    return c.json(
      {
        error: "Internal server error",
        message: "Failed to fetch user projects",
      },
      500
    );
  }
};
