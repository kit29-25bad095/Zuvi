import { bffErrorResponse, noStoreJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import { passportIdSchema } from "@/lib/schemas/commerce";

type RouteContext = { params: Promise<{ passportId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { passportId } = await context.params;
  const parsedId = passportIdSchema.safeParse(passportId);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error, "Invalid passport ID.");
  }

  try {
    const result = await commerceBffRequest<Record<string, unknown>>(
      `/api/assurance/passports/${parsedId.data}`,
      { method: "GET", requiresAuth: true }
    );
    return noStoreJson(result);
  } catch (error) {
    return bffErrorResponse(error, "Unable to load this Order Assurance Passport.");
  }
}
