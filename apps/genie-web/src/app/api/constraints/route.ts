import { assertSameOrigin, bffErrorResponse, noStoreJson, readBoundedJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import { updateLedgerSchema, type ConstraintConflict, type ConstraintLedger } from "@/lib/schemas/account";

export async function GET() {
  try {
    const result = await commerceBffRequest<{
      success: true;
      ledgerVersion: number;
      ledger: ConstraintLedger;
    }>("/api/constraints", { method: "GET", requiresAuth: true });

    return noStoreJson({
      success: true,
      ledgerVersion: result.ledgerVersion,
      ledger: result.ledger,
    });
  } catch (error) {
    return bffErrorResponse(error, "Unable to load your constraint ledger.");
  }
}

export async function PATCH(request: Request) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  const bodyResult = await readBoundedJson(request);
  if (!bodyResult.ok) return bodyResult.response;

  const parsed = updateLedgerSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, "Invalid constraint ledger update.");
  }

  try {
    const result = await commerceBffRequest<{
      success: true;
      previousVersion: number;
      ledgerVersion: number;
      conflictsAdded: ConstraintConflict[];
      ledger: ConstraintLedger;
    }>("/api/constraints", {
      method: "PATCH",
      body: parsed.data,
      requiresAuth: true,
    });

    return noStoreJson({
      success: true,
      previousVersion: result.previousVersion,
      ledgerVersion: result.ledgerVersion,
      conflictsAdded: result.conflictsAdded,
      ledger: result.ledger,
    });
  } catch (error) {
    return bffErrorResponse(error, "Unable to update your constraint ledger.");
  }
}
