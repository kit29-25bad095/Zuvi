import { bffErrorResponse, noStoreJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import {
  extractQueryRecord,
  restaurantQuerySchema,
  type RestaurantListResponse,
} from "@/lib/schemas/catalog";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const rawQuery = extractQueryRecord(url.searchParams);
  const parsed = restaurantQuerySchema.safeParse(rawQuery);

  if (!parsed.success) {
    return validationErrorResponse(parsed.error, "Invalid restaurant search parameters.");
  }

  try {
    const result = await commerceBffRequest<RestaurantListResponse>("/api/restaurants", {
      method: "GET",
      query: parsed.data,
      requiresAuth: false,
    });
    return noStoreJson(result);
  } catch (error) {
    return bffErrorResponse(error, "Unable to load restaurants from the catalogue.");
  }
}
