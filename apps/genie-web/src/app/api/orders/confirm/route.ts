import { assertSameOrigin, bffErrorResponse, noStoreJson, readBoundedJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import { confirmOrderSchema, type ConfirmOrderResponse } from "@/lib/schemas/commerce";

export async function POST(request: Request) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  const bodyResult = await readBoundedJson(request);
  if (!bodyResult.ok) return bodyResult.response;

  const parsed = confirmOrderSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, "Invalid order confirmation request.");
  }

  const bodyPayload: { confirmationId: string; extraConfirmed?: boolean } = {
    confirmationId: parsed.data.confirmationId,
  };
  if (parsed.data.extraConfirmed !== undefined) {
    bodyPayload.extraConfirmed = parsed.data.extraConfirmed;
  }

  try {
    const result = await commerceBffRequest<ConfirmOrderResponse>("/api/orders/confirm", {
      method: "POST",
      body: bodyPayload,
      requiresAuth: true,
      timeoutMs: 15_000,
    });
    return noStoreJson(result, 201);
  } catch (error) {
    // Never retry failed order confirmation automatically.
    return bffErrorResponse(error, "Order confirmation could not be completed.");
  }
}
