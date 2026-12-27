import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { ToolRegistrationContext } from "./index.js";
import { toToolError, toToolSuccess } from "./tool-result.js";

const addToCartInputSchema = z
  .object({
    dishId: z
      .string()
      .trim()
      .min(1, "dishId is required")
      .max(10, "dishId is too long")
      .regex(/^[A-Za-z0-9_-]+$/, "dishId contains invalid characters")
      .describe("Dish ID to add to the cart (for example: D0001)."),
    quantity: z
      .number()
      .int("quantity must be a whole integer")
      .min(1, "quantity must be at least 1")
      .max(99, "quantity cannot exceed 99")
      .describe("Quantity to add (integer from 1 to 99)."),
  })
  .strict();

const viewCartInputSchema = z.object({}).strict();

export function registerCartTools(
  server: McpServer,
  context: ToolRegistrationContext
): void {
  server.registerTool(
    "add_to_cart",
    {
      title: "Add Dish to Cart",
      description:
        "Add a dish to the authenticated user's active cart (requires Bearer authentication). " +
        "Authoritative prices, single-restaurant consistency, restaurant open status, diet compatibility, and allergen checks are enforced by the Commerce API. " +
        "If allergen metadata is missing for an allergy-restricted user, the API rejects the item with UNCERTAIN_ALLERGEN_METADATA — never claim an item was added if an error is returned.",
      inputSchema: addToCartInputSchema,
    },
    async (args, ctx) => {
      try {
        const result = await context.commerceApi.request("/api/cart/items", {
          method: "POST",
          requiresAuth: true,
          body: {
            dishId: args.dishId,
            quantity: args.quantity,
          },
          signal: ctx.mcpReq.signal,
        });

        return toToolSuccess(result);
      } catch (error) {
        return toToolError(error);
      }
    }
  );

  server.registerTool(
    "view_cart",
    {
      title: "View Cart",
      description:
        "Retrieve the authenticated user's active cart, including restaurant details, dishes, quantities, authoritative database prices, subtotal, and allergen metadata flags (requires Bearer authentication).",
      inputSchema: viewCartInputSchema,
    },
    async (_args, ctx) => {
      try {
        const result = await context.commerceApi.request("/api/cart", {
          method: "GET",
          requiresAuth: true,
          signal: ctx.mcpReq.signal,
        });

        return toToolSuccess(result);
      } catch (error) {
        return toToolError(error);
      }
    }
  );
}
