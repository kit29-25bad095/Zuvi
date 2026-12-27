import { assertSameOrigin, bffErrorResponse, noStoreJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import { uuidSchema, type ZuviAddress } from "@/lib/schemas/account";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  const { id } = await context.params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error, "Invalid address ID.");
  }

  try {
    const result = await commerceBffRequest<{ success: true; address: ZuviAddress }>(
      `/api/addresses/${parsedId.data}/default`,
      { method: "POST", requiresAuth: true }
    );
    return noStoreJson({ success: true, address: result.address });
  } catch (error) {
    return bffErrorResponse(error, "Unable to set default address.");
  }
}
