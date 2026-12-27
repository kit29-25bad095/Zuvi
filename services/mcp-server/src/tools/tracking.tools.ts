import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { ToolRegistrationContext } from "./index.js";
import { toToolError, toToolSuccess } from "./tool-result.js";

const orderIdInputSchema = z
  .object({
    orderId: z
      .string()
      .uuid("Invalid order ID format")
      .describe("UUID of the order belonging to the authenticated user."),
  })
  .strict();

export function registerTrackingTools(
  server: McpServer,
  context: ToolRegistrationContext
): void {
  server.registerTool(
    "track_order",
    {
      title: "Track Order",
      description:
        "Retrieve current status and lifecycle progress for an order owned by the authenticated user via GET /api/orders/:orderId/track (requires Bearer authentication). " +
        "IMPORTANT: tracking.isSimulated=true means order lifecycle tracking and ETAs are simulated for prototype demonstration — " +
        "there is NO live restaurant dispatch, real driver location, or GPS tracking. Never invent delivery updates or ETAs.",
      inputSchema: orderIdInputSchema,
    },
    async (args, ctx) => {
      try {
        const path = `/api/orders/${encodeURIComponent(args.orderId)}/track`;
        const result = await context.commerceApi.request(path, {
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

  server.registerTool(
    "cancel_order",
    {
      title: "Cancel Order",
      description:
        "Cancel an eligible order owned by the authenticated user via POST /api/orders/:orderId/cancel (requires Bearer authentication). " +
        "Cancellation is enforced atomically by the Commerce API and is permitted ONLY while status is PLACED or ACCEPTED " +
        "(not PREPARING, OUT_FOR_DELIVERY, DELIVERED, or already CANCELLED). " +
        "Never claim an order was cancelled unless the Commerce API returns success.",
      inputSchema: orderIdInputSchema,
    },
    async (args, ctx) => {
      try {
        const path = `/api/orders/${encodeURIComponent(args.orderId)}/cancel`;
        const result = await context.commerceApi.request(path, {
          method: "POST",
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
