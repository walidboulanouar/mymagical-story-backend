import { createRoute } from "@hono/zod-openapi";
import { z } from "zod";
import type { Context } from "hono"
import { prisma } from "../db/index.js";
import { supabase } from "../supabase/client.js";
import { UserService } from "../services/userService.js";

// Schemas
const signupSchema = z.object({
    name: z.string().nullable(),
    id: z.string().uuid(), 
    email: z.string().email(),
    role: z.enum(["ADMIN", "USER"]), 
    avatarUrl: z.string().optional(),
});

const signinSchema = z.object({
    email: z.string().email(),
    password: z.string().min(6),
});

const passwordResetSchema = z.object({
    email: z.string().email(),
});

const userResponseSchema = z.object({
    message: z.string(),
    data: z.object({
        id: z.string().uuid(),
        name: z.string().nullable(),
        email: z.string().email(),
        role: z.enum(["ADMIN", "USER"]),
        createdAt: z.date(),
        updatedAt: z.date(),
    })
});

const signinResponseSchema = z.object({
    message: z.string(),
    user: z.object({
        id: z.string().uuid(),
        email: z.string(),
        name: z.string().nullable(),
        role: z.enum(["ADMIN", "USER"]),
    }),
    session: z.object({
        access_token: z.string(),
        refresh_token: z.string(),
    }),
});

// Signup Route
export const CreateUserInDB = createRoute({
    method: "post",
    path: "/signup",
    tags: ["Auth"],
    request: {
        body: {
            content: {
                "application/json": {
                    schema: signupSchema,
                },
            },
        },
    },
    responses: {
        200: {
            description: "user created successfully",
            content: {
                "application/json": {
                    schema: userResponseSchema,
                },
            },
        },
        500: {
            description: "Internal server error",
            content: {
                "application/json": {
                    schema: z.object({
                        message: z.string(),
                        error: z.string(),
                    }),
                },
            },
        },
    },
})

// Signin Route
export const SigninUser = createRoute({
    method: "post",
    path: "/signin",
    tags: ["Auth"],
    request: {
        body: {
            content: {
                "application/json": {
                    schema: signinSchema,
                },
            },
        },
    },
    responses: {
        200: {
            description: "User signed in successfully",
            content: {
                "application/json": {
                    schema: signinResponseSchema,
                },
            },
        },
        401: {
            description: "Invalid credentials",
            content: {
                "application/json": {
                    schema: z.object({
                        message: z.string(),
                        error: z.string(),
                    }),
                },
            },
        },
        404: {
            description: "User not found in database",
            content: {
                "application/json": {
                    schema: z.object({
                        message: z.string(),
                        error: z.string(),
                    }),
                },
            },
        },
        500: {
            description: "Internal server error",
            content: {
                "application/json": {
                    schema: z.object({
                        message: z.string(),
                        error: z.string(),
                    }),
                },
            },
        },
    },
})

// Password Reset Route
export const ResetPassword = createRoute({
    method: "post",
    path: "/reset-password",
    tags: ["Auth"],
    request: {
        body: {
            content: {
                "application/json": {
                    schema: passwordResetSchema,
                },
            },
        },
    },
    responses: {
        200: {
            description: "Password reset email sent",
            content: {
                "application/json": {
                    schema: z.object({
                        message: z.string(),
                    }),
                },
            },
        },
        500: {
            description: "Internal server error",
            content: {
                "application/json": {
                    schema: z.object({
                        message: z.string(),
                        error: z.string(),
                    }),
                },
            },
        },
    },
})

// Logout Route
export const LogoutUser = createRoute({
    method: "post",
    path: "/logout",
    tags: ["Auth"],
    responses: {
        200: {
            description: "User logged out successfully",
            content: {
                "application/json": {
                    schema: z.object({
                        message: z.string(),
                    }),
                },
            },
        },
        500: {
            description: "Internal server error",
            content: {
                "application/json": {
                    schema: z.object({
                        message: z.string(),
                        error: z.string(),
                    }),
                },
            },
        },
    },
})

// Handler Functions
export const CreateUserInDBHandler = async (c: Context) => {
    try {
        const body = await c.req.json()
        const validatedBody = signupSchema.parse(body)
        const {id, name, email, role, avatarUrl} = validatedBody
        
        // Use UserService for consistent user creation
        const user = await UserService.createEmailUser({
            id,
            name,
            email,
            role,
        });
        
        const responseData = {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role as "ADMIN" | "USER",
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
        }
        
        return c.json({ message: "User created successfully", data: responseData }, 200);
    } catch (error) {
        console.error("Error processing request in CreateUserInDBHandler:", error);
        return c.json({ message: "An error occurred.", error: (error as Error).message }, 500);
    }
}

export const SigninUserHandler = async (c: Context) => {
    try {
        const body = await c.req.json()
        const { email, password } = signinSchema.parse(body)
        
        // Authenticate with Supabase
        const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password,
        })
        
        if (error) {
            return c.json({ 
                message: "Invalid credentials", 
                error: error.message 
            }, 401)
        }
        
        if (!data.user || !data.session) {
            return c.json({ 
                message: "Authentication failed", 
                error: "No user or session returned" 
            }, 401)
        }
        
        // Get user from database to get role and other info
        const dbUser = await prisma.user.findUnique({
            where: { id: data.user.id }
        })
        
        if (!dbUser) {
            return c.json({ 
                message: "User not found in database", 
                error: "User exists in Supabase but not in backend" 
            }, 404)
        }
        
        // Set session cookies
        c.header('Set-Cookie', `sb-access-token=${data.session.access_token}; HttpOnly; Path=/; Max-Age=${data.session.expires_in}; SameSite=Lax`)
        c.header('Set-Cookie', `sb-refresh-token=${data.session.refresh_token}; HttpOnly; Path=/; Max-Age=${30 * 24 * 60 * 60}; SameSite=Lax`)
        
        return c.json({
            message: "User signed in successfully",
            user: {
                id: dbUser.id,
                email: dbUser.email,
                name: dbUser.name,
                role: dbUser.role,
            },
            session: {
                access_token: data.session.access_token,
                refresh_token: data.session.refresh_token,
            }
        }, 200)
        
    } catch (error) {
        console.error("Error in SigninUserHandler:", error)
        return c.json({ 
            message: "An error occurred during signin", 
            error: (error as Error).message 
        }, 500)
    }
}

export const ResetPasswordHandler = async (c: Context) => {
    try {
        const body = await c.req.json()
        const { email } = passwordResetSchema.parse(body)
        
        // Send password reset email via Supabase
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
            redirectTo: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/reset-password`,
        })
        
        if (error) {
            return c.json({ 
                message: "Failed to send reset email", 
                error: error.message 
            }, 500)
        }
        
        return c.json({
            message: "Password reset email sent successfully. Please check your inbox."
        }, 200)
        
    } catch (error) {
        console.error("Error in ResetPasswordHandler:", error)
        return c.json({ 
            message: "An error occurred while sending reset email", 
            error: (error as Error).message 
        }, 500)
    }
}

// OAuth User Sync Route
export const SyncOAuthUser = createRoute({
    method: "post",
    path: "/sync-oauth-user",
    tags: ["Auth"],
    responses: {
        200: {
            description: "OAuth user synced successfully",
            content: {
                "application/json": {
                    schema: userResponseSchema,
                },
            },
        },
        401: {
            description: "Unauthorized",
            content: {
                "application/json": {
                    schema: z.object({
                        message: z.string(),
                        error: z.string(),
                    }),
                },
            },
        },
        500: {
            description: "Internal server error",
            content: {
                "application/json": {
                    schema: z.object({
                        message: z.string(),
                        error: z.string(),
                    }),
                },
            },
        },
    },
})

// OAuth User Sync Service Function
export async function syncOAuthUser(supabaseUser: any): Promise<any> {
    return UserService.syncSupabaseUser(supabaseUser);
}

// OAuth User Sync Handler
export const SyncOAuthUserHandler = async (c: Context) => {
    try {
        const supabaseUser = c.get("user");
        
        if (!supabaseUser) {
            return c.json({ 
                message: "No authenticated user found", 
                error: "User not found in request context" 
            }, 401);
        }

        const backendUser = await syncOAuthUser(supabaseUser);
        
        const responseData = {
            id: backendUser.id,
            name: backendUser.name,
            email: backendUser.email,
            role: backendUser.role as "ADMIN" | "USER",
            createdAt: backendUser.createdAt,
            updatedAt: backendUser.updatedAt,
        };
        
        return c.json({ 
            message: "OAuth user synced successfully", 
            data: responseData 
        }, 200);
        
    } catch (error) {
        console.error("Error in SyncOAuthUserHandler:", error);
        return c.json({ 
            message: "Failed to sync OAuth user", 
            error: (error as Error).message 
        }, 500);
    }
};

export const LogoutUserHandler = async (c: Context) => {
    try {
        // Clear session cookies
        c.header('Set-Cookie', 'sb-access-token=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax')
        c.header('Set-Cookie', 'sb-refresh-token=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax')
        
        return c.json({
            message: "User logged out successfully"
        }, 200)
        
    } catch (error) {
        console.error("Error in LogoutUserHandler:", error)
        return c.json({ 
            message: "An error occurred during logout", 
            error: (error as Error).message 
        }, 500)
    }
}

