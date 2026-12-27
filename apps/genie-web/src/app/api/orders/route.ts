import { bffErrorResponse, noStoreJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import {
  extractQueryRecord,
  listOrdersQuerySchema,
  type OrderListResponse,
} from "@/lib/schemas/orders";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = listOrdersQuerySchema.safeParse(extractQueryRecord(url.searchParams));
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, "Invalid order history filter parameters.");
  }

  try {
    const result = await commerceBffRequest<OrderListResponse>("/api/orders", {
      method: "GET",
      query: parsed.data,
      requiresAuth: true,
    });
    return noStoreJson(result);
  } catch (error) {
    return bffErrorResponse(error, "Unable to load your order history.");
  }
}
