import { swaggerUI } from "@hono/swagger-ui";
import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi";
import "dotenv/config";
import { cors } from "hono/cors";
import { supabaseAuth } from "./middleware/auth.js";
import type { Context } from "hono";

// Auth routes
import {
    CreateUserInDB,
    CreateUserInDBHandler,
    SigninUser,
    SigninUserHandler,
    ResetPassword,
    ResetPasswordHandler,
    LogoutUser,
    LogoutUserHandler,
    SyncOAuthUser,
    SyncOAuthUserHandler
} from "./routes/auth.js";

// Template routes
import {
  createTemplateHandler,
  createTemplateRoute,
  deleteManyTemplatesHandler,
  deleteManyTemplatesRoute,
  deleteOneTemplateHandler,
  deleteOneTemplateRoute,
  getOneTemplateHandler,
  getOneTemplateRoute,
  getTemplatesHandler,
  getTemplatesRoute,
  updateTemplateHandler,
  updateTemplateRoute,
} from "./routes/template.js";

// AI Story creation (CSG-001 related)
import {
  createStoryHandler,
  createStoryRoute,
} from "./routes/templates/create-story.js";

// Admin routes
import {
  createAdminTemplateHandler,
  createAdminTemplateRoute,
} from "./routes/admin/create-template.js";
import {
  getUsersHandler,
  getUsersRoute,
} from "./routes/admin/users.js";
import {
  getContentStatsHandler,
  getContentStatsRoute,
} from "./routes/admin/content-stats.js";

// User routes
import { getCurrentUserHandler, getCurrentUserRoute, syncUserHandler, syncUserRoute } from "./routes/user.js";
import {
    getAllTemplatesHandler,
    getAllTemplatesRoute,
} from "./routes/user/choiceTemplate.js";
import {
  getUserStorybooksHandler,
  getUserStorybooksRoute,
  deleteUserStorybookHandler,
  deleteUserStorybookRoute,
  deleteManyUserStorybooksHandler,
  deleteManyUserStorybooksRoute,
} from "./routes/user/storybooks.js";
import {
  getUserTemplatesHandler,
  getUserTemplatesRoute,
  deleteUserTemplateHandler,
  deleteUserTemplateRoute,
  deleteManyUserTemplatesHandler,
  deleteManyUserTemplatesRoute,
  testAuthHandler,
  testAuthRoute,
} from "./routes/user/templates.js";
import {
  getUserProfileHandler,
  getUserProfileRoute,
} from "./routes/user/profile.js";
import {
  getUserProjectsHandler,
  getUserProjectsRoute,
} from "./routes/user/projects.js";
import {
  getUserStatsHandler,
  getUserStatsRoute,
} from "./routes/user/stats.js";

// Other routes
import {
    createPostHandler,
    createPostRoute,
} from "./routes/CreateStoryBook.js";
import { buyBookHandler, buyBookRoute } from "./routes/payment/onetimePayment.js";
import { checkoutHandler, checkoutRoute } from "./routes/payment/stripeCheckout.js";
import { verifyAndGenerateHandler, verifyAndGenerateRoute } from "./routes/payment/verifyandcontinuePdf.js";
import { stripeWebhookHandler, stripeWebhookRoute } from "./routes/payment/webhooks.js";
import { getProjectPdfHandler, getProjectPdfRoute } from "./routes/projectspdf.js";
import {
    getSecureImageUrlHandler,
    getSecureImageUrlRoute,
} from "./routes/secure-image-url.js";
import {
    healthCheckHandler,
    healthCheckRoute,
} from "./routes/health.js";
const app = new OpenAPIHono();

app.use(
  "*",
  cors({
    origin: (origin) => {
      // Allow requests with no origin (mobile apps, etc.)
      if (!origin) return origin;

      const allowedOrigins = [
        // Local development
        "http://localhost:3000",
        "http://localhost:3002",
        // Production
        "https://my-magical-story-web.vercel.app",
        "https://mymagical-story-backend.vercel.app"
      ];

      return allowedOrigins.includes(origin) ? origin : null;
    },
    allowHeaders: ["Content-Type", "Authorization", "X-Requested-With", "X-Admin-Access"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 86400, // 24 hours
    credentials: true,
  })
);
// Error handling
app.onError((err, c) => {
  console.error("Unhandled error:", err);
  return c.json(
    {
      error: "Internal Server Error",
      message: err.message || "Something went wrong",
    },
    500
  );
});

// Authentication middleware
app.use("/templates/*", supabaseAuth);
app.use("/template", supabaseAuth);
app.use("/user/storybooks", supabaseAuth);
app.use("/user/storybooks/*", supabaseAuth);
app.use("/user/templates", supabaseAuth);
app.use("/user/templates/*", supabaseAuth);
app.use("/user/me", supabaseAuth);
app.use("/user/sync", supabaseAuth);
app.use("/sync-oauth-user", supabaseAuth);
app.use("/post-data/*", supabaseAuth);
app.use("/project/*", supabaseAuth);
app.use("/payment/*", supabaseAuth);
app.use("/admin/*", supabaseAuth); // Admin routes require authentication

// Auth routes
app.openapi(CreateUserInDB, CreateUserInDBHandler);
app.openapi(SigninUser, SigninUserHandler);
app.openapi(ResetPassword, ResetPasswordHandler);
app.openapi(LogoutUser, LogoutUserHandler);
app.openapi(SyncOAuthUser, SyncOAuthUserHandler);

// User routes
const userApp = new OpenAPIHono();
userApp.openapi(getUsersRoute, getUsersHandler);
userApp.openapi(getCurrentUserRoute, getCurrentUserHandler);
userApp.openapi(syncUserRoute, syncUserHandler);
userApp.openapi(getUserProfileRoute, getUserProfileHandler);
userApp.openapi(getUserProjectsRoute, getUserProjectsHandler);
userApp.openapi(getUserStatsRoute, getUserStatsHandler);
app.route("/user", userApp);

// Other routes 
app.openapi(createPostRoute, createPostHandler);
app.openapi(getSecureImageUrlRoute, getSecureImageUrlHandler);

// AI Story creation (CSG-001 related) - Register before template routes to avoid path conflicts
app.openapi(createStoryRoute, createStoryHandler);
console.log("✓ createStoryRoute registered (CSG-001)");

// Template CRUD routes
app.openapi(createTemplateRoute, createTemplateHandler);
app.openapi(getTemplatesRoute, getTemplatesHandler);
app.openapi(getOneTemplateRoute, getOneTemplateHandler);
app.openapi(updateTemplateRoute, updateTemplateHandler);
app.openapi(deleteOneTemplateRoute, deleteOneTemplateHandler);
app.openapi(deleteManyTemplatesRoute, deleteManyTemplatesHandler);

// Admin routes
app.openapi(createAdminTemplateRoute, createAdminTemplateHandler);
console.log("✓ Admin create template route registered");

console.log("✓ Admin get users route already registered in userApp");

app.openapi(getContentStatsRoute, getContentStatsHandler);
console.log("✓ Admin get content stats route registered");

// Additional routes
app.openapi(getAllTemplatesRoute, getAllTemplatesHandler); // ✅ ENABLED: Correct handler for choicetemplate page
app.openapi(getUserStorybooksRoute, getUserStorybooksHandler);
app.openapi(deleteUserStorybookRoute, deleteUserStorybookHandler);
app.openapi(deleteManyUserStorybooksRoute, deleteManyUserStorybooksHandler);
// app.openapi(getUserTemplatesRoute, getUserTemplatesHandler); // ❌ DISABLED: Buggy handler with isSystem: true filter
app.openapi(deleteUserTemplateRoute, deleteUserTemplateHandler);
app.openapi(deleteManyUserTemplatesRoute, deleteManyUserTemplatesHandler);
app.openapi(testAuthRoute, testAuthHandler);
app.openapi(getProjectPdfRoute, getProjectPdfHandler);

// Payment routes
app.openapi(checkoutRoute, checkoutHandler);
app.openapi(buyBookRoute, buyBookHandler);
app.openapi(verifyAndGenerateRoute, verifyAndGenerateHandler);
app.openapi(stripeWebhookRoute, stripeWebhookHandler);

// Health check
app.get("/health", healthCheckHandler);

// Swagger UI
app.get("/ui", swaggerUI({
  url: "/doc",
  spec: {
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          description: "Enter your JWT token from signin endpoint"
        },
        cookieAuth: {
          type: "apiKey",
          in: "cookie",
          name: "sb-access-token",
          description: "Supabase access token cookie"
        }
      }
    },
    security: [
      { bearerAuth: [] },
      { cookieAuth: [] }
    ]
  }
}));

// OpenAPI documentation
app.doc("/doc", {
  openapi: "3.0.0",
  info: {
    version: "1.0.0",
    title: "MyMagicStory API",
    description: "API for MyMagicStory",
  },
});

export default app;