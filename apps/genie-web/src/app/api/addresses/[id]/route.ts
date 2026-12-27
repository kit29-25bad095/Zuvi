import { assertSameOrigin, bffErrorResponse, noStoreJson, readBoundedJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import { updateAddressSchema, uuidSchema, type ZuviAddress } from "@/lib/schemas/account";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error, "Invalid address ID.");
  }

  try {
    const result = await commerceBffRequest<{ success: true; address: ZuviAddress }>(
      `/api/addresses/${parsedId.data}`,
      { method: "GET", requiresAuth: true }
    );
    return noStoreJson({ success: true, address: result.address });
  } catch (error) {
    return bffErrorResponse(error, "Unable to load this address.");
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  const { id } = await context.params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error, "Invalid address ID.");
  }

  const bodyResult = await readBoundedJson(request);
  if (!bodyResult.ok) return bodyResult.response;

  const parsedBody = updateAddressSchema.safeParse(bodyResult.data);
  if (!parsedBody.success) {
    return validationErrorResponse(parsedBody.error, "Invalid address update.");
  }

  try {
    const result = await commerceBffRequest<{ success: true; address: ZuviAddress }>(
      `/api/addresses/${parsedId.data}`,
      { method: "PATCH", body: parsedBody.data, requiresAuth: true }
    );
    return noStoreJson({ success: true, address: result.address });
  } catch (error) {
    return bffErrorResponse(error, "Unable to update this address.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  const { id } = await context.params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error, "Invalid address ID.");
  }

  try {
    const result = await commerceBffRequest<{ success: true; deletedId: string }>(
      `/api/addresses/${parsedId.data}`,
      { method: "DELETE", requiresAuth: true }
    );
    return noStoreJson({ success: true, deletedId: result.deletedId });
  } catch (error) {
    return bffErrorResponse(error, "Unable to delete this address.");
  }
}
