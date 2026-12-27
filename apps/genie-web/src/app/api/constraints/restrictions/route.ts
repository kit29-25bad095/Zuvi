import { assertSameOrigin, bffErrorResponse, noStoreJson, readBoundedJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import { addRestrictionRequestSchema, type ConstraintLedger } from "@/lib/schemas/account";

export async function POST(request: Request) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  const bodyResult = await readBoundedJson(request);
  if (!bodyResult.ok) return bodyResult.response;

  const parsed = addRestrictionRequestSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, "Invalid restriction details.");
  }

  try {
    const result = await commerceBffRequest<{
      success: true;
      ledgerVersion: number;
      ledger: ConstraintLedger;
    }>("/api/constraints/restrictions", {
      method: "POST",
      body: parsed.data,
      requiresAuth: true,
    });

    return noStoreJson(
      {
        success: true,
        ledgerVersion: result.ledgerVersion,
        ledger: result.ledger,
      },
      201
    );
  } catch (error) {
    return bffErrorResponse(error, "Unable to add this restriction.");
  }
}
