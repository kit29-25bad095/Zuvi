import { assertSameOrigin, bffErrorResponse, noStoreJson, readBoundedJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import { createPreviewSchema, type OrderAssurancePassport } from "@/lib/schemas/commerce";

export async function POST(request: Request) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  const bodyResult = await readBoundedJson(request);
  if (!bodyResult.ok) return bodyResult.response;

  const parsed = createPreviewSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, "Invalid assurance evaluation request.");
  }

  try {
    const result = await commerceBffRequest<{
      success: true;
      overallStatus: "PASS" | "BLOCK" | "UNCERTAIN";
      canConfirm: boolean;
      passportId: string;
      passport: OrderAssurancePassport;
      conflicts: unknown[];
    }>("/api/assurance/evaluate", {
      method: "POST",
      body: parsed.data.addressId ? { addressId: parsed.data.addressId } : {},
      requiresAuth: true,
    });
    return noStoreJson(result);
  } catch (error) {
    return bffErrorResponse(error, "Unable to evaluate order assurance.");
  }
}
