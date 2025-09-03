import { createRoute } from "@hono/zod-openapi";
import type { Context } from "hono";
import Stripe from "stripe";
import { z } from "zod";
import { prisma } from "../../db/index.js";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2025-08-27.basil",
});

const requestBodySchema = z.object({
  type: z.enum(["subscription"]),
});

export const checkoutRoute = createRoute({
  method: "post",
  path: "/payment/checkout",
  tags: ["Stripe"],
  request: {
    body: {
      content: {  
        "application/json": {
          schema: requestBodySchema,
        },
      },
    },
  },
  responses: {
    200: { description: "Checkout session created" },
    400: { description: "Invalid request" },
    401: { description: "Unauthorized" },
    500: { description: "Internal server error" },
  },
});

export const checkoutHandler = async (c: Context) => {
  console.log('=== STRIPE CHECKOUT REQUEST STARTED ===');
  const user = c.get("user");
  console.log('User authenticated:', !!user);
  if (!user) {
    console.log('User not authenticated - returning 401');
    return c.json({ error: "User not authenticated" }, 401);
  }

  const body = requestBodySchema.safeParse(await c.req.json());
  console.log('Request body validation:', body.success);
  if (!body.success) {
    console.log('Invalid request body:', body.error.issues);
    return c.json({ error: "Invalid request", details: body.error.issues }, 400);
  }

  try {
    console.log('Checking environment variables...');
    console.log('STRIPE_SECRET_KEY exists:', !!process.env.STRIPE_SECRET_KEY);
    console.log('STRIPE_SUBSCRIPTION_PRICE_ID exists:', !!process.env.STRIPE_SUBSCRIPTION_PRICE_ID);
    console.log('FRONTEND_URL exists:', !!process.env.FRONTEND_URL);

    // Ensure user has a Stripe customer ID
    console.log('Looking up user in database:', user.id);
    const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
    console.log('Database user found:', !!dbUser);
    console.log('Existing stripeCustomerId:', dbUser?.stripeCustomerId);

    let stripeCustomerId = dbUser?.stripeCustomerId;
    if (!stripeCustomerId) {
      console.log('Creating new Stripe customer...');
      const customer = await stripe.customers.create({
        email: user.email,
        name: user.name || undefined,
      });
      stripeCustomerId = customer.id;
      console.log('New Stripe customer created:', stripeCustomerId);

      console.log('Updating user with stripeCustomerId...');
      await prisma.user.update({
        where: { id: user.id },
        data: { stripeCustomerId },
      });
      console.log('User updated successfully');
    }

    console.log('Creating Stripe checkout session...');
    console.log('Price ID:', process.env.STRIPE_SUBSCRIPTION_PRICE_ID);
    console.log('Frontend URL:', process.env.FRONTEND_URL);

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      payment_method_types: ["card"],
      customer: stripeCustomerId,
      line_items: [
        {
          price: process.env.STRIPE_SUBSCRIPTION_PRICE_ID!,
          quantity: 1,
        },
      ],
      cancel_url: `${process.env.FRONTEND_URL}/dashboard?canceled=true`,
      success_url: `${process.env.FRONTEND_URL}/dashboard?success=true`,
    });

    console.log('Stripe session created successfully');
    console.log('Session URL:', session.url);
    console.log('Session ID:', session.id);

    const response = { url: session.url };
    console.log('Returning response:', response);
    console.log('=== STRIPE CHECKOUT REQUEST COMPLETED ===');

    return c.json(response);
  } catch (error: any) {
    console.error("=== STRIPE CHECKOUT ERROR ===");
    console.error("Error type:", error.type);
    console.error("Error message:", error.message);
    console.error("Error code:", error.code);
    console.error("Full error:", error);
    console.error("=== END STRIPE CHECKOUT ERROR ===");
    return c.json({ error: error.message || "Internal server error" }, 500);
  }
};
