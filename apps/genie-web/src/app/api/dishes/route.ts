import { bffErrorResponse, noStoreJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import {
  dishSearchQuerySchema,
  extractQueryRecord,
  type DishSearchResponse,
} from "@/lib/schemas/catalog";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = dishSearchQuerySchema.safeParse(extractQueryRecord(url.searchParams));

  if (!parsed.success) {
    return validationErrorResponse(parsed.error, "Invalid dish search parameters.");
  }

  try {
    const result = await commerceBffRequest<DishSearchResponse>("/api/dishes", {
      method: "GET",
      query: parsed.data,
      requiresAuth: false,
    });
    return noStoreJson(result);
  } catch (error) {
    return bffErrorResponse(error, "Unable to search dishes from the catalogue.");
  }
}
