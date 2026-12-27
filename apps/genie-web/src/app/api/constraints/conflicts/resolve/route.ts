import { assertSameOrigin, bffErrorResponse, noStoreJson, readBoundedJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import { resolveConflictsSchema, type ConstraintLedger } from "@/lib/schemas/account";

export async function POST(request: Request) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  const bodyResult = await readBoundedJson(request);
  if (!bodyResult.ok) return bodyResult.response;

  const parsed = resolveConflictsSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, "Invalid conflict resolution payload.");
  }

  try {
    const result = await commerceBffRequest<{
      success: true;
      previousVersion: number;
      ledgerVersion: number;
      ledger: ConstraintLedger;
    }>("/api/constraints/conflicts/resolve", {
      method: "POST",
      body: parsed.data,
      requiresAuth: true,
    });

    return noStoreJson({
      success: true,
      previousVersion: result.previousVersion,
      ledgerVersion: result.ledgerVersion,
      ledger: result.ledger,
    });
  } catch (error) {
    return bffErrorResponse(error, "Unable to resolve conflicts.");
  }
}
