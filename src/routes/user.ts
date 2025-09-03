import { createRoute, z } from "@hono/zod-openapi";
import type { Context } from "hono";
import { prisma } from "../db/index.js";

// Schema for user response
const userResponseSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string().nullable(),
  role: z.enum(["USER", "ADMIN"]),
  avatarUrl: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  isSubscribed: z.boolean(),
  plan: z.enum(["free", "paid"]),
});

// Schema for user sync
const userSyncSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string().nullable(),
  role: z.enum(["USER", "ADMIN"]),
  avatarUrl: z.string().nullable(),
});

export const getUsersRoute = createRoute({
  method: "get",
  path: "/",
  tags: ["Users"],
  responses: {
    200: {
      description: "Users fetched successfully",
    },
    401: {
      description: "Unauthorized",
    },
  },
});

export const getUsersHandler = async (c: Context) => {
  const user = c.get("user")
  console.log(user)
  return c.json({"Hellow" : "we have made it this far"});
};

// New route to get current user data
export const getCurrentUserRoute = createRoute({
  method: "get",
  path: "/me",
  tags: ["Users"],
  responses: {
    200: {
      description: "Current user data fetched successfully",
      content: {
        "application/json": {
          schema: userResponseSchema,
        },
      },
    },
    401: {
      description: "Unauthorized",
    },
    404: {
      description: "User not found",
    },
  },
});

export const getCurrentUserHandler = async (c: Context) => {
  try {
    const supabaseUser = c.get("user");

    if (!supabaseUser) {
      return c.json({ error: "User not found" }, 404);
    }

    // Fetch user data from database with subscription information
    const userDetails = await prisma.user.findUnique({
      where: {
        id: supabaseUser.id,
      },
      select: {
        id: true,
        email: true,
        name: true,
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

    if (!userDetails) {
      return c.json({ error: "User not found in database" }, 404);
    }

    // Determine if user has an active subscription
    const isSubscribed = userDetails.subscriptions.length > 0;
    const plan = isSubscribed ? "paid" : "free";

    const userResponse = {
      ...userDetails,
      subscriptions: undefined, // Remove subscriptions array from response
      isSubscribed,
      plan,
    };

    return c.json(userResponse, 200);
  } catch (error) {
    console.error("Error fetching current user:", error);
    return c.json({ error: "Internal server error" }, 500);
  }
};

// New route to sync user data
export const syncUserRoute = createRoute({
  method: "post",
  path: "/sync",
  tags: ["Users"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: userSyncSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "User synced successfully",
      content: {
        "application/json": {
          schema: userResponseSchema,
        },
      },
    },
    401: {
      description: "Unauthorized",
    },
    500: {
      description: "Internal server error",
    },
  },
});

export const syncUserHandler = async (c: Context) => {
  try {
    const supabaseUser = c.get("user");
    
    if (!supabaseUser) {
      return c.json({ error: "User not found" }, 401);
    }

    const body = await c.req.json();
    const validatedBody = userSyncSchema.parse(body);

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { id: supabaseUser.id },
    });

    let user;
    if (existingUser) {
      // Update existing user
      user = await prisma.user.update({
        where: { id: supabaseUser.id },
        data: {
          email: validatedBody.email,
          name: validatedBody.name,
          role: validatedBody.role,
          avatarUrl: validatedBody.avatarUrl,
        },
        select: {
          id: true,
          email: true,
          name: true,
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
    } else {
      // Create new user
      user = await prisma.user.create({
        data: {
          id: supabaseUser.id,
          email: validatedBody.email,
          name: validatedBody.name,
          role: validatedBody.role,
          avatarUrl: validatedBody.avatarUrl,
        },
        select: {
          id: true,
          email: true,
          name: true,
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
    }

    // Determine subscription status for response
    const isSubscribed = user.subscriptions.length > 0;
    const plan = isSubscribed ? "paid" : "free";

    const userResponse = {
      ...user,
      subscriptions: undefined, // Remove subscriptions array from response
      isSubscribed,
      plan,
    };

    return c.json(userResponse, 200);
  } catch (error) {
    console.error("Error syncing user:", error);
    return c.json({ error: "Internal server error" }, 500);
  }
};
