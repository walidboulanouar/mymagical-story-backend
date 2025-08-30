import { swaggerUI } from "@hono/swagger-ui";
import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi";
import "dotenv/config";
import { cors } from "hono/cors";
import { supabaseAuth } from "./middleware/auth.js";
import type { Context } from "hono";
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

// Debug: Check if template routes are imported
console.log("Template routes imported:", {
    createTemplateRoute: !!createTemplateRoute,
    getTemplatesRoute: !!getTemplatesRoute,
    getOneTemplateRoute: !!getOneTemplateRoute,
    updateTemplateRoute: !!updateTemplateRoute,
    deleteOneTemplateRoute: !!deleteOneTemplateRoute,
    deleteManyTemplatesRoute: !!deleteManyTemplatesRoute,
});
import { getCurrentUserHandler, getCurrentUserRoute, getUsersHandler, getUsersRoute, syncUserHandler, syncUserRoute } from "./routes/user.js";
import {
    getAllTemplatesHandler,
    getAllTemplatesRoute,
} from "./routes/user/choiceTemplate.js";
import {
    getUserStorybooksHandler,
    getUserStorybooksRoute,
} from "./routes/user/storybooks.js";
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
    allowHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 86400, // 24 hours
    credentials: true,
  })
);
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

// All template routes are now authenticated
app.use("/templates/*", supabaseAuth);
app.use("/template", supabaseAuth)
app.use("/user/storybooks", supabaseAuth)
app.use("/user/templates", supabaseAuth)
app.use("/user/me", supabaseAuth)
app.use("/user/sync", supabaseAuth)
app.use("/sync-oauth-user", supabaseAuth)
app.use("/post-data/*", supabaseAuth)
app.use("/project/*", supabaseAuth)
//stirpe authenticated
app.use("/payment/*", supabaseAuth)

//authentication - using OpenAPI routes
app.openapi(CreateUserInDB, CreateUserInDBHandler);
app.openapi(SigninUser, SigninUserHandler);
app.openapi(ResetPassword, ResetPasswordHandler);
app.openapi(LogoutUser, LogoutUserHandler);
app.openapi(SyncOAuthUser, SyncOAuthUserHandler);

const userApp = new OpenAPIHono();

userApp.openapi(getUsersRoute, getUsersHandler);
userApp.openapi(getCurrentUserRoute, getCurrentUserHandler);
userApp.openapi(syncUserRoute, syncUserHandler);

app.route("/user", userApp);
// Using OpenAPI route
app.openapi(createPostRoute, createPostHandler);
app.openapi(getSecureImageUrlRoute, getSecureImageUrlHandler);

// --- All Template CRUD Routes ---
// Using OpenAPI routes
console.log("Registering template routes...");
try {
  app.openapi(createTemplateRoute, createTemplateHandler);
  console.log("✓ createTemplateRoute registered");
} catch (error) {
  console.error("✗ Failed to register createTemplateRoute:", error instanceof Error ? error.message : String(error));
}

try {
  app.openapi(getTemplatesRoute, getTemplatesHandler);
  console.log("✓ getTemplatesRoute registered");
} catch (error) {
  console.error("✗ Failed to register getTemplatesRoute:", error instanceof Error ? error.message : String(error));
}

try {
  app.openapi(getOneTemplateRoute, getOneTemplateHandler);
  console.log("✓ getOneTemplateRoute registered");
} catch (error) {
  console.error("✗ Failed to register getOneTemplateRoute:", error instanceof Error ? error.message : String(error));
}

try {
  app.openapi(updateTemplateRoute, updateTemplateHandler);
  console.log("✓ updateTemplateRoute registered");
} catch (error) {
  console.error("✗ Failed to register updateTemplateRoute:", error instanceof Error ? error.message : String(error));
}

try {
  app.openapi(deleteOneTemplateRoute, deleteOneTemplateHandler);
  console.log("✓ deleteOneTemplateRoute registered");
} catch (error) {
  console.error("✗ Failed to register deleteOneTemplateRoute:", error instanceof Error ? error.message : String(error));
}

try {
  app.openapi(deleteManyTemplatesRoute, deleteManyTemplatesHandler);
  console.log("✓ deleteManyTemplatesRoute registered");
} catch (error) {
  console.error("✗ Failed to register deleteManyTemplatesRoute:", error instanceof Error ? error.message : String(error));
}

console.log("Template routes registration completed");

// Test route with simple schema
const testTemplateRoute = createRoute({
  method: 'get',
  path: '/test-templates',
  tags: ['Test'],
  responses: {
    200: {
      description: 'Test template route',
      content: {
        'application/json': {
          schema: z.object({
            message: z.string(),
            templates: z.array(z.object({
              id: z.string(),
              title: z.string(),
            }))
          })
        }
      }
    }
  }
});

const testTemplateHandler = async (c: Context) => {
  return c.json({ message: 'Test route working', templates: [] as { id: string; title: string; }[] }, 200);
};

app.openapi(testTemplateRoute, testTemplateHandler);
console.log("✓ Test template route registered");

// --- End of Template CRUD Routes ---

app.openapi(getAllTemplatesRoute, getAllTemplatesHandler);
app.openapi(getUserStorybooksRoute, getUserStorybooksHandler);

// dashboard story book generation place.
app.openapi(getProjectPdfRoute, getProjectPdfHandler);
//stripe
app.openapi(checkoutRoute, checkoutHandler);
app.openapi(buyBookRoute, buyBookHandler);
app.openapi(verifyAndGenerateRoute, verifyAndGenerateHandler);
app.openapi(stripeWebhookRoute, stripeWebhookHandler);

// Health check endpoint (no authentication required)
app.get("/health", healthCheckHandler);


app.get("/ui", swaggerUI({ url: "/doc" }));
app.doc("/doc", {
  openapi: "3.0.0",
  info: {
    version: "1.0.0",
    title: "MyMagicStory API",
    description: "API for MyMagicStory",
  },
});

export default app;