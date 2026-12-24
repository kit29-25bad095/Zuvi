import { createHash, randomUUID } from "node:crypto";
import type {
  AssuranceEvaluationInput,
  AssuranceReport,
  OrderAssurancePassport,
  PassportItemSummary,
} from "../types/assurance.types.js";
import { getAllergenMetadataStatus, normalizeAllergens } from "../validators/allergen.validator.js";
import { evaluateOrderAssurance } from "../engine/assurance.engine.js";

export function computeAssuranceSnapshotHash(payload: {
  userId: string;
  cartId: string | null;
  restaurantId: string | null;
  addressId: string | null;
  items: Array<{ dishId: string; quantity: number; unitPrice: number }>;
  total: number;
  ledgerVersion: number;
  diet: string;
  jainRequired: boolean;
  declaredAllergens: string[];
  maxBudget: number | null;
  maxDeliveryMinutes: number | null;
}): string {
  const canonical = {
    ...payload,
    declaredAllergens: [...payload.declaredAllergens].sort(),
    items: [...payload.items].sort((a, b) => a.dishId.localeCompare(b.dishId)),
  };
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

export function generateOrderAssurancePassport(
  input: AssuranceEvaluationInput,
  report: AssuranceReport = evaluateOrderAssurance(input),
  passportId: string = `oap_${randomUUID()}`,
): OrderAssurancePassport {
  const items: PassportItemSummary[] = input.items
    .filter((item): item is typeof item & { dish: NonNullable<typeof item.dish> } => item.dish !== null)
    .map((item) => {
      const allergens = normalizeAllergens(item.dish.allergens);
      return {
        dishId: item.dish.id,
        dishName: item.dish.name,
        vegType: item.dish.vegType,
        jainFriendly: item.dish.jainFriendly,
        spiceLevel: item.dish.spiceLevel,
        allergens,
        allergenMetadataStatus: getAllergenMetadataStatus(item.dish.allergens),
        prepMinutes: item.dish.prepMinutes,
        unitPrice: item.dish.price,
        quantity: item.quantity,
        lineTotal: item.dish.price * item.quantity,
      };
    });

  const snapshotHash = computeAssuranceSnapshotHash({
    userId: input.userId,
    cartId: input.cartId,
    restaurantId: input.restaurant?.id ?? null,
    addressId: input.address?.id ?? null,
    items: items.map((i) => ({
      dishId: i.dishId,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
    })),
    total: report.pricing.total,
    ledgerVersion: input.ledger.ledgerVersion ?? 1,
    diet: input.ledger.diet,
    jainRequired: input.ledger.jainRequired,
    declaredAllergens: input.ledger.declaredAllergens,
    maxBudget: input.ledger.maxBudget,
    maxDeliveryMinutes: input.ledger.maxDeliveryMinutes,
  });

  return {
    passportId,
    passportType: "ORDER_ASSURANCE_PASSPORT",
    isAuthorizationCredential: false,
    userId: input.userId,
    cartId: input.cartId,
    orderPreviewId: input.orderPreviewId ?? null,
    engineVersion: report.engineVersion,
    evaluatedAt: report.evaluatedAt,
    overallStatus: report.overallStatus,
    canConfirm: report.canConfirm,
    restaurant: input.restaurant
      ? {
          id: input.restaurant.id,
          name: input.restaurant.name,
          city: input.restaurant.city,
          cuisine: input.restaurant.cuisine,
          isOpen: input.restaurant.isOpen,
        }
      : null,
    items,
    pricing: report.pricing,
    eta: report.eta,
    validators: report.validators,
    constraintSummary: report.constraintSummary,
    blockingReasons: report.blockingReasons,
    uncertaintyReasons: report.uncertaintyReasons,
    warnings: report.warnings,
    requiresExtraConfirmation: report.requiresExtraConfirmation,
    highValueThreshold: report.highValueThreshold,
    hasUncertainAllergenMetadata: report.hasUncertainAllergenMetadata,
    snapshotHash,
    disclaimer: report.disclaimer,
  };
}
