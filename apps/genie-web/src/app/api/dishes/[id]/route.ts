import { bffErrorResponse, noStoreJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import { dishIdSchema, type DishWithRestaurant } from "@/lib/schemas/catalog";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const parsedId = dishIdSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error, "Invalid dish ID.");
  }

  try {
    const result = await commerceBffRequest<{
      success: true;
      dish: DishWithRestaurant;
      allergenSafetyNote?: string;
    }>(`/api/dishes/${parsedId.data}`, { method: "GET", requiresAuth: false });
    return noStoreJson(result);
  } catch (error) {
    return bffErrorResponse(error, "Unable to load dish details.");
  }
}
