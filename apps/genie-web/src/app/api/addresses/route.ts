import { assertSameOrigin, bffErrorResponse, noStoreJson, readBoundedJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import { createAddressSchema, type ZuviAddress } from "@/lib/schemas/account";

export async function GET() {
  try {
    const result = await commerceBffRequest<{ success: true; count: number; addresses: ZuviAddress[] }>(
      "/api/addresses",
      { method: "GET", requiresAuth: true }
    );
    return noStoreJson({
      success: true,
      count: result.count,
      addresses: result.addresses,
    });
  } catch (error) {
    return bffErrorResponse(error, "Unable to load your addresses.");
  }
}

export async function POST(request: Request) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  const bodyResult = await readBoundedJson(request);
  if (!bodyResult.ok) return bodyResult.response;

  const parsed = createAddressSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, "Invalid address details.");
  }

  try {
    const result = await commerceBffRequest<{ success: true; address: ZuviAddress }>(
      "/api/addresses",
      { method: "POST", body: parsed.data, requiresAuth: true }
    );
    return noStoreJson({ success: true, address: result.address }, 201);
  } catch (error) {
    return bffErrorResponse(error, "Unable to save this address.");
  }
}
