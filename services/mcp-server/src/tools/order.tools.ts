import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { ToolRegistrationContext } from "./index.js";
import { toToolError, toToolSuccess } from "./tool-result.js";

const ORDER_CONFIRM_TIMEOUT_MS = 15_000;

const dietSchema = z.enum(["veg", "jain", "eggetarian", "nonveg"]);

const allergensArraySchema = z
  .array(
    z
      .string()
      .trim()
      .min(1, "Allergen entry cannot be empty")
      .max(50, "Allergen entry is too long")
      .regex(/^[A-Za-z_]+$/, "Allergens must contain only letters and underscores")
  )
  .max(25, "Too many allergens specified");

const constraintOptionsSchema = z
  .object({
    diet: dietSchema.optional(),
    addAllergens: allergensArraySchema.optional(),
    jainRequired: z.boolean().optional(),
    maxBudget: z
      .number()
      .int("maxBudget must be an integer")
      .positive("maxBudget must be positive")
      .max(1_000_000)
      .nullable()
      .optional(),
    maxDeliveryMinutes: z
      .number()
      .int("maxDeliveryMinutes must be an integer")
      .positive("maxDeliveryMinutes must be positive")
      .max(240)
      .nullable()
      .optional(),
    preferredCuisines: z.array(z.string().trim().min(1).max(100)).max(10).optional(),
    cuisinePriority: z.enum(["hard", "soft"]).optional(),
    spicePreference: z
      .object({
        min: z.number().int().min(0).max(5).optional(),
        max: z.number().int().min(0).max(5).optional(),
        priority: z.enum(["hard", "soft"]).optional(),
      })
      .strict()
      .nullable()
      .optional(),
    addRestrictions: z
      .array(
        z
          .object({
            type: z.enum([
              "exclude_dish_keyword",
              "exclude_ingredient",
              "exclude_cuisine",
              "custom",
            ]),
            value: z.string().trim().min(1).max(100),
            priority: z.enum(["hard", "soft"]).optional(),
          })
          .strict()
      )
      .max(20)
      .optional(),
  })
  .strict();

const previewOrderInputSchema = z
  .object({
    addressId: z
      .string()
      .uuid("Invalid addressId format")
      .optional()
      .describe("Optional saved delivery address UUID; defaults to user's default address."),
    constraints: constraintOptionsSchema
      .optional()
      .describe(
        "Optional inline constraints evaluated during preview only (NOT persisted for confirmation; update persistent constraints via the constraint ledger API)."
      ),
  })
  .strict();

const placeOrderInputSchema = z
  .object({
    confirmationId: z
      .string()
      .trim()
      .min(1, "confirmationId is required")
      .max(128, "confirmationId is too long")
      .describe(
        "Single-use confirmationId returned by a passing preview_order response (valid for 5 minutes)."
      ),
    extraConfirmed: z
      .boolean()
      .optional()
      .describe(
        "Explicit additional user confirmation required ONLY for orders above ₹2,000. Never set to true automatically without explicit user approval."
      ),
  })
  .strict();

type ConstraintOptionsInput = z.infer<typeof constraintOptionsSchema>;

function normalizeConstraints(
  constraints: ConstraintOptionsInput | undefined
): ConstraintOptionsInput | undefined {
  if (constraints === undefined) {
    return undefined;
  }

  return {
    ...(constraints.diet !== undefined ? { diet: constraints.diet } : {}),
    ...(constraints.addAllergens !== undefined
      ? { addAllergens: constraints.addAllergens.map((a) => a.toLowerCase()) }
      : {}),
    ...(constraints.jainRequired !== undefined
      ? { jainRequired: constraints.jainRequired }
      : {}),
    ...(constraints.maxBudget !== undefined
      ? { maxBudget: constraints.maxBudget }
      : {}),
    ...(constraints.maxDeliveryMinutes !== undefined
      ? { maxDeliveryMinutes: constraints.maxDeliveryMinutes }
      : {}),
    ...(constraints.preferredCuisines !== undefined
      ? { preferredCuisines: constraints.preferredCuisines }
      : {}),
    ...(constraints.cuisinePriority !== undefined
      ? { cuisinePriority: constraints.cuisinePriority }
      : {}),
    ...(constraints.spicePreference !== undefined
      ? { spicePreference: constraints.spicePreference }
      : {}),
    ...(constraints.addRestrictions !== undefined
      ? { addRestrictions: constraints.addRestrictions }
      : {}),
  };
}

export function registerOrderTools(
  server: McpServer,
  context: ToolRegistrationContext
): void {
  server.registerTool(
    "preview_order",
    {
      title: "Preview Order",
      description:
        "Generate an Order Assurance preview and single-use confirmationId for the authenticated user's active cart (requires Bearer authentication). " +
        "The Commerce API runs the Order Assurance Engine (OAE) and returns the complete assuranceReport, pricing, ETA, expiresAt, canConfirm, and requiresExtraConfirmation (> ₹2,000). " +
        "IMPORTANT: Preview-only inline constraints are NOT persisted for confirmation — confirm re-validates strictly against the persisted constraint ledger. " +
        "Only proceed to place_order after reviewing a PASS preview and obtaining explicit user confirmation.",
      inputSchema: previewOrderInputSchema,
    },
    async (args, ctx) => {
      try {
        const normalizedConstraints = normalizeConstraints(args.constraints);
        const body = {
          ...(args.addressId !== undefined ? { addressId: args.addressId } : {}),
          ...(normalizedConstraints !== undefined
            ? { constraints: normalizedConstraints }
            : {}),
        };

        const result = await context.commerceApi.request("/api/orders/preview", {
          method: "POST",
          requiresAuth: true,
          body,
          signal: ctx.mcpReq.signal,
        });

        return toToolSuccess(result);
      } catch (error) {
        return toToolError(error);
      }
    }
  );

  server.registerTool(
    "place_order",
    {
      title: "Place Order (Confirm Preview)",
      description:
        "Confirm and place an order using a valid, single-use confirmationId from preview_order via POST /api/orders/confirm (requires Bearer authentication). " +
        "Never fabricates, reuses, or bypasses confirmation IDs, and never sets extraConfirmed=true automatically. " +
        "For orders above ₹2,000, explicit extra user confirmation is required before passing extraConfirmed=true. " +
        "Do not claim an order was placed unless the Commerce API returns success.",
      inputSchema: placeOrderInputSchema,
    },
    async (args, ctx) => {
      try {
        const body = {
          confirmationId: args.confirmationId,
          ...(args.extraConfirmed !== undefined
            ? { extraConfirmed: args.extraConfirmed }
            : {}),
        };

        const result = await context.commerceApi.request("/api/orders/confirm", {
          method: "POST",
          requiresAuth: true,
          body,
          timeoutMs: ORDER_CONFIRM_TIMEOUT_MS,
          signal: ctx.mcpReq.signal,
        });

        return toToolSuccess(result);
      } catch (error) {
        return toToolError(error);
      }
    }
  );
}
