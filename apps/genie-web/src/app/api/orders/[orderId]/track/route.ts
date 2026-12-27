import { bffErrorResponse, noStoreJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import { uuidSchema } from "@/lib/schemas/account";
import type { OrderTrackResponse } from "@/lib/schemas/orders";

type RouteContext = { params: Promise<{ orderId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { orderId } = await context.params;
  const parsedId = uuidSchema.safeParse(orderId);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error, "Invalid order ID.");
  }

  try {
    const result = await commerceBffRequest<OrderTrackResponse>(
      `/api/orders/${parsedId.data}/track`,
      { method: "GET", requiresAuth: true }
    );
    return noStoreJson(result);
  } catch (error) {
    return bffErrorResponse(error, "Unable to retrieve order tracking status.");
  }
}
