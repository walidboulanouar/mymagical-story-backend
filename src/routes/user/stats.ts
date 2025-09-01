import { createRoute } from "@hono/zod-openapi";
import type { Context } from "hono";
import { z } from "zod";
import { prisma } from "../../db/index.js";

// User stats response schema
const userStatsResponseSchema = z.object({
  message: z.string(),
  data: z.object({
    totalProjects: z.number(),
    totalStorybooks: z.number(),
    accountAge: z.number(),
    lastActivity: z.string(),
    subscriptionStatus: z.string().optional(),
  }),
});

// GET user stats route
export const getUserStatsRoute = createRoute({
  method: "get",
  path: "/user/stats",
  tags: ["User"],
  responses: {
    200: {
      description: "User stats fetched successfully",
      content: {
        "application/json": {
          schema: userStatsResponseSchema,
        },
      },
    },
    401: { description: "Unauthorized" },
    500: { description: "Internal server error" },
  },
});

export const getUserStatsHandler = async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    // Fetch user details
    const userDetails = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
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

    // Fetch user's projects count
    const projectCount = await prisma.project.count({
      where: { userId: user.id },
    });

    // Calculate account age in days
    const accountAge = Math.floor(
      (Date.now() - userDetails.createdAt.getTime()) / (1000 * 60 * 60 * 24)
    );

    // Determine subscription status
    const isSubscribed = userDetails.subscriptions.length > 0;
    const subscriptionStatus = isSubscribed ? "active" : "inactive";

    const response = {
      message: "User stats fetched successfully",
      data: {
        totalProjects: projectCount,
        totalStorybooks: projectCount, // For now, treat projects as storybooks
        accountAge,
        lastActivity: userDetails.updatedAt.toISOString(),
        subscriptionStatus,
      },
    };

    return c.json(response);
  } catch (error) {
    console.error("Error fetching user stats:", error);
    return c.json(
      {
        error: "Internal server error",
        message: "Failed to fetch user stats",
      },
      500
    );
  }
};
