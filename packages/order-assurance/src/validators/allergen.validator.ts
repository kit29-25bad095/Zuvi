import type {
  AllergenMetadataStatus,
  AssuranceEvaluationInput,
  AssuranceStatus,
  DishCandidate,
  Finding,
  ValidatorResult,
} from "../types/assurance.types.js";

export function normalizeAllergens(
  allergens: string[] | null | undefined,
): string[] {
  if (!Array.isArray(allergens)) {
    return [];
  }
  return [
    ...new Set(
      allergens
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}

export function getAllergenMetadataStatus(
  allergens: string[] | null | undefined,
): AllergenMetadataStatus {
  return Array.isArray(allergens) && normalizeAllergens(allergens).length > 0
    ? "DECLARED"
    : "MISSING";
}

export interface SingleDishAllergenCheck {
  status: AssuranceStatus;
  code?: string;
  matchedAllergens: string[];
  allergenMetadataStatus: AllergenMetadataStatus;
  reason: string;
  warning?: string;
}

export function checkSingleDishAllergens(
  dish: Pick<DishCandidate, "id" | "name" | "allergens">,
  declaredAllergens: string[],
): SingleDishAllergenCheck {
  const userAllergens = normalizeAllergens(declaredAllergens);
  const metadataStatus = getAllergenMetadataStatus(dish.allergens);
  const dishAllergens = normalizeAllergens(dish.allergens);

  if (userAllergens.length === 0) {
    if (metadataStatus === "MISSING") {
      return {
        status: "PASS",
        matchedAllergens: [],
        allergenMetadataStatus: "MISSING",
        reason: `No allergen restrictions declared for user.`,
        warning: `Dish '${dish.name}' (${dish.id}) has missing/empty allergen metadata, which does NOT prove it is allergen-free.`,
      };
    }
    return {
      status: "PASS",
      matchedAllergens: [],
      allergenMetadataStatus: "DECLARED",
      reason: `No allergen restrictions declared for user.`,
    };
  }

  const matched = dishAllergens.filter((allergen) =>
    userAllergens.includes(allergen),
  );

  // Definite violation takes precedence (BLOCK).
  if (matched.length > 0) {
    return {
      status: "BLOCK",
      code: "ALLERGEN_RESTRICTION",
      matchedAllergens: matched,
      allergenMetadataStatus: metadataStatus,
      reason: `Dish '${dish.name}' (${dish.id}) contains restricted allergen(s): ${matched.join(", ")}.`,
    };
  }

  // Empty/missing allergen metadata must NEVER produce PASS for allergy-restricted users.
  if (metadataStatus === "MISSING") {
    return {
      status: "UNCERTAIN",
      code: "UNCERTAIN_ALLERGEN_METADATA",
      matchedAllergens: [],
      allergenMetadataStatus: "MISSING",
      reason: `Dish '${dish.name}' (${dish.id}) has missing/empty allergen metadata and cannot be verified free of: ${userAllergens.join(", ")}.`,
    };
  }

  return {
    status: "PASS",
    matchedAllergens: [],
    allergenMetadataStatus: "DECLARED",
    reason: `Declared allergen metadata for '${dish.name}' (${dish.id}) does not list: ${userAllergens.join(", ")}.`,
  };
}

export function validateAllergens(
  input: AssuranceEvaluationInput,
): ValidatorResult {
  const findings: Finding[] = [];
  const warnings: Finding[] = [];
  const userAllergens = normalizeAllergens(input.ledger.declaredAllergens);
  let hasBlock = false;
  let hasUncertain = false;
  let missingMetadataCount = 0;

  if (input.items.length === 0) {
    return {
      validator: "allergen",
      status: "BLOCK",
      isSafetyCritical: true,
      summary: "Cannot validate allergens for an empty cart.",
      findings: [
        {
          code: "CART_EMPTY",
          validator: "allergen",
          severity: "BLOCK",
          scope: "cart",
          message: "No items present to validate allergen restrictions.",
        },
      ],
      warnings,
      evidence: { declaredAllergens: userAllergens, checkedItems: 0 },
    };
  }

  for (const item of input.items) {
    if (!item.dish) {
      missingMetadataCount += 1;
      if (userAllergens.length > 0) {
        hasUncertain = true;
        findings.push({
          code: "UNCERTAIN_ALLERGEN_METADATA",
          validator: "allergen",
          severity: "UNCERTAIN",
          scope: "dish",
          dishId: item.dishId,
          message: `Dish '${item.dishId}' metadata is missing; cannot verify free of declared allergens (${userAllergens.join(", ")}).`,
        });
      } else {
        warnings.push({
          code: "MISSING_ALLERGEN_METADATA",
          validator: "allergen",
          severity: "WARNING",
          scope: "dish",
          dishId: item.dishId,
          message: `Dish '${item.dishId}' has missing allergen metadata.`,
        });
      }
      continue;
    }

    const result = checkSingleDishAllergens(item.dish, userAllergens);
    if (result.allergenMetadataStatus === "MISSING") {
      missingMetadataCount += 1;
    }

    if (result.status === "BLOCK") {
      hasBlock = true;
      findings.push({
        code: result.code ?? "ALLERGEN_RESTRICTION",
        validator: "allergen",
        severity: "BLOCK",
        scope: "dish",
        dishId: item.dish.id,
        dishName: item.dish.name,
        message: result.reason,
        evidence: {
          matchedAllergens: result.matchedAllergens,
          declaredDishAllergens: normalizeAllergens(item.dish.allergens),
          userAllergens,
          allergenMetadataStatus: result.allergenMetadataStatus,
        },
      });
    } else if (result.status === "UNCERTAIN") {
      hasUncertain = true;
      findings.push({
        code: result.code ?? "UNCERTAIN_ALLERGEN_METADATA",
        validator: "allergen",
        severity: "UNCERTAIN",
        scope: "dish",
        dishId: item.dish.id,
        dishName: item.dish.name,
        message: result.reason,
        evidence: {
          declaredDishAllergens: [],
          userAllergens,
          allergenMetadataStatus: "MISSING",
        },
      });
    } else if (result.warning) {
      warnings.push({
        code: "MISSING_ALLERGEN_METADATA",
        validator: "allergen",
        severity: "WARNING",
        scope: "dish",
        dishId: item.dish.id,
        dishName: item.dish.name,
        message: result.warning,
        evidence: { allergenMetadataStatus: "MISSING" },
      });
    }
  }

  const status: AssuranceStatus = hasBlock
    ? "BLOCK"
    : hasUncertain
      ? "UNCERTAIN"
      : "PASS";

  return {
    validator: "allergen",
    status,
    isSafetyCritical: true,
    summary:
      status === "PASS"
        ? userAllergens.length === 0
          ? "No user allergen restrictions declared."
          : `All ${input.items.length} item(s) have declared allergen metadata free of: ${userAllergens.join(", ")}.`
        : status === "BLOCK"
          ? "One or more items contain a declared user allergen."
          : "Allergen safety cannot be verified due to missing/empty allergen metadata.",
    findings,
    warnings,
    evidence: {
      declaredAllergens: userAllergens,
      checkedItems: input.items.length,
      missingMetadataCount,
      note:
        missingMetadataCount > 0
          ? "Empty allergen lists never prove a dish is allergen-free."
          : "Based on declared catalogue allergen metadata (not a medical guarantee).",
    },
  };
}
