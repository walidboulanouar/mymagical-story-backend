import { createRoute } from "@hono/zod-openapi";
import type { Context } from "hono";
import { z } from "zod";
import { prisma } from "../../db/index.js";

// User profile response schema
const userProfileResponseSchema = z.object({
  message: z.string(),
  data: z.object({
    id: z.string(),
    email: z.string(),
    name: z.string().nullable(),
    role: z.enum(["ADMIN", "USER"]),
    avatarUrl: z.string().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
    preferences: z.object({
      theme: z.string().optional(),
      language: z.string().optional(),
      notifications: z.boolean().optional(),
    }).optional(),
  }),
});

// GET user profile route
export const getUserProfileRoute = createRoute({
  method: "get",
  path: "/user/profile",
  tags: ["User"],
  responses: {
    200: {
      description: "User profile fetched successfully",
      content: {
        "application/json": {
          schema: userProfileResponseSchema,
        },
      },
    },
    401: { description: "Unauthorized" },
    404: { description: "User not found" },
    500: { description: "Internal server error" },
  },
});

export const getUserProfileHandler = async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    // Fetch user profile
    const userProfile = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatarUrl: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!userProfile) return c.json({ error: "User not found" }, 404);

    const response = {
      message: "User profile fetched successfully",
      data: {
        ...userProfile,
        createdAt: userProfile.createdAt.toISOString(),
        updatedAt: userProfile.updatedAt.toISOString(),
        preferences: {
          theme: "light", // Default preferences
          language: "en",
          notifications: true,
        },
      },
    };

    return c.json(response);
  } catch (error) {
    console.error("Error fetching user profile:", error);
    return c.json(
      {
        error: "Internal server error",
        message: "Failed to fetch user profile",
      },
      500
    );
  }
};
