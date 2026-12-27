import { bffErrorResponse, noStoreJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import { uuidSchema } from "@/lib/schemas/account";
import type { OrderPreviewResponse } from "@/lib/schemas/commerce";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error, "Invalid preview ID.");
  }

  try {
    const result = await commerceBffRequest<{
      success: true;
      preview: OrderPreviewResponse;
    }>(`/api/orders/preview/${parsedId.data}`, {
      method: "GET",
      requiresAuth: true,
    });
    return noStoreJson({ success: true, preview: result.preview });
  } catch (error) {
    return bffErrorResponse(error, "Unable to load this order preview.");
  }
}
