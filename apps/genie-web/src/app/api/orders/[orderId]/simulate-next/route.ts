import { assertSameOrigin, bffErrorResponse, noStoreJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import { uuidSchema } from "@/lib/schemas/account";
import type { OrderSimulateNextResponse } from "@/lib/schemas/orders";

type RouteContext = { params: Promise<{ orderId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  const { orderId } = await context.params;
  const parsedId = uuidSchema.safeParse(orderId);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error, "Invalid order ID.");
  }

  try {
    const result = await commerceBffRequest<OrderSimulateNextResponse>(
      `/api/orders/${parsedId.data}/simulate-next`,
      { method: "POST", requiresAuth: true }
    );
    return noStoreJson(result);
  } catch (error) {
    return bffErrorResponse(error, "Unable to advance simulated order status.");
  }
}
