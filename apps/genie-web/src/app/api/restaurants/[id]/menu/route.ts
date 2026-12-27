import { bffErrorResponse, noStoreJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import {
  extractQueryRecord,
  menuQuerySchema,
  restaurantIdSchema,
  type MenuResponse,
} from "@/lib/schemas/catalog";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const parsedId = restaurantIdSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error, "Invalid restaurant ID.");
  }

  const url = new URL(request.url);
  const parsedQuery = menuQuerySchema.safeParse(extractQueryRecord(url.searchParams));
  if (!parsedQuery.success) {
    return validationErrorResponse(parsedQuery.error, "Invalid menu filter parameters.");
  }

  try {
    const result = await commerceBffRequest<MenuResponse>(
      `/api/restaurants/${parsedId.data}/menu`,
      {
        method: "GET",
        query: parsedQuery.data,
        requiresAuth: false,
      }
    );
    return noStoreJson(result);
  } catch (error) {
    return bffErrorResponse(error, "Unable to load this restaurant menu.");
  }
}
