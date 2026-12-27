import { assertSameOrigin, bffErrorResponse, noStoreJson, readBoundedJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import { createPreviewSchema, type OrderPreviewResponse } from "@/lib/schemas/commerce";

export async function POST(request: Request) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  const bodyResult = await readBoundedJson(request);
  if (!bodyResult.ok) return bodyResult.response;

  const parsed = createPreviewSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, "Invalid order preview request.");
  }

  try {
    const result = await commerceBffRequest<{
      success: true;
      preview: OrderPreviewResponse;
    }>("/api/orders/preview", {
      method: "POST",
      body: parsed.data.addressId ? { addressId: parsed.data.addressId } : {},
      requiresAuth: true,
    });
    return noStoreJson({ success: true, preview: result.preview }, 201);
  } catch (error) {
    return bffErrorResponse(error, "Unable to generate an order preview.");
  }
}
