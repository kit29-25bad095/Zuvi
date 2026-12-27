import { assertSameOrigin, bffErrorResponse, noStoreJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import {
  deleteRestrictionQuerySchema,
  restrictionIdSchema,
  type ConstraintLedger,
} from "@/lib/schemas/account";

type RouteContext = { params: Promise<{ restrictionId: string }> };

export async function DELETE(request: Request, context: RouteContext) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  const { restrictionId } = await context.params;
  const parsedId = restrictionIdSchema.safeParse(restrictionId);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error, "Invalid restriction ID.");
  }

  const url = new URL(request.url);
  const rawQuery: Record<string, string> = {};
  const expectedVersionParam = url.searchParams.get("expectedVersion");
  const overrideParam = url.searchParams.get("explicitSafetyOverride");
  if (expectedVersionParam !== null) rawQuery.expectedVersion = expectedVersionParam;
  if (overrideParam !== null) rawQuery.explicitSafetyOverride = overrideParam;

  const parsedQuery = deleteRestrictionQuerySchema.safeParse(rawQuery);
  if (!parsedQuery.success) {
    return validationErrorResponse(parsedQuery.error, "Invalid restriction delete query parameters.");
  }

  try {
    const result = await commerceBffRequest<{
      success: true;
      removedRestrictionId: string;
      ledgerVersion: number;
      ledger: ConstraintLedger;
    }>(`/api/constraints/restrictions/${parsedId.data}`, {
      method: "DELETE",
      query: {
        expectedVersion: parsedQuery.data.expectedVersion,
        explicitSafetyOverride: parsedQuery.data.explicitSafetyOverride,
      },
      requiresAuth: true,
    });

    return noStoreJson({
      success: true,
      removedRestrictionId: result.removedRestrictionId,
      ledgerVersion: result.ledgerVersion,
      ledger: result.ledger,
    });
  } catch (error) {
    return bffErrorResponse(error, "Unable to remove this restriction.");
  }
}
