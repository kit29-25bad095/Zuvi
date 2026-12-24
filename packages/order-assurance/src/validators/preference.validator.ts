import type {
  AssuranceEvaluationInput,
  AssuranceStatus,
  Finding,
  ValidatorResult,
} from "../types/assurance.types.js";

export function validatePreferences(
  input: AssuranceEvaluationInput,
): ValidatorResult {
  const findings: Finding[] = [];
  const warnings: Finding[] = [];
  let hasHardBlock = false;
  const ledger = input.ledger;

  // 1. Cuisine preferences (hard vs soft)
  if (ledger.preferredCuisines.length > 0 && input.restaurant) {
    const restCuisine = input.restaurant.cuisine.trim().toLowerCase();
    const matchesCuisine = ledger.preferredCuisines.some(
      (c) => c.trim().toLowerCase() === restCuisine,
    );
    if (!matchesCuisine) {
      if (ledger.cuisinePriority === "hard") {
        hasHardBlock = true;
        findings.push({
          code: "CUISINE_RESTRICTION",
          validator: "preference",
          severity: "BLOCK",
          scope: "cart",
          message: `Restaurant cuisine '${input.restaurant.cuisine}' does not match required cuisine(s): ${ledger.preferredCuisines.join(", ")}.`,
          evidence: {
            restaurantCuisine: input.restaurant.cuisine,
            preferredCuisines: ledger.preferredCuisines,
            priority: "hard",
          },
        });
      } else {
        warnings.push({
          code: "CUISINE_PREFERENCE_MISMATCH",
          validator: "preference",
          severity: "WARNING",
          scope: "cart",
          message: `Restaurant cuisine '${input.restaurant.cuisine}' differs from preferred cuisine(s): ${ledger.preferredCuisines.join(", ")}.`,
          evidence: {
            restaurantCuisine: input.restaurant.cuisine,
            preferredCuisines: ledger.preferredCuisines,
            priority: "soft",
          },
        });
      }
    }
  }

  // 2. Spice preference (hard vs soft)
  if (ledger.spicePreference) {
    const { min, max, priority } = ledger.spicePreference;
    for (const item of input.items) {
      if (!item.dish) continue;
      const spice = item.dish.spiceLevel;
      const tooLow = min !== undefined && spice < min;
      const tooHigh = max !== undefined && spice > max;

      if (tooLow || tooHigh) {
        const msg = tooLow
          ? `Dish '${item.dish.name}' (${item.dish.id}) has spice level ${spice}, below preferred minimum ${min}.`
          : `Dish '${item.dish.name}' (${item.dish.id}) has spice level ${spice}, above preferred maximum ${max}.`;

        if (priority === "hard") {
          hasHardBlock = true;
          findings.push({
            code: "SPICE_RESTRICTION",
            validator: "preference",
            severity: "BLOCK",
            scope: "dish",
            dishId: item.dish.id,
            dishName: item.dish.name,
            message: msg,
            evidence: { spiceLevel: spice, min, max, priority },
          });
        } else {
          warnings.push({
            code: "SPICE_PREFERENCE_MISMATCH",
            validator: "preference",
            severity: "WARNING",
            scope: "dish",
            dishId: item.dish.id,
            dishName: item.dish.name,
            message: msg,
            evidence: { spiceLevel: spice, min, max, priority },
          });
        }
      }
    }
  }

  // 3. Explicit restrictions (keyword / cuisine / custom)
  for (const restriction of ledger.explicitRestrictions) {
    const target = restriction.value.trim().toLowerCase();
    if (!target) continue;

    if (restriction.type === "exclude_cuisine" && input.restaurant) {
      if (input.restaurant.cuisine.trim().toLowerCase() === target) {
        const finding: Finding = {
          code: "EXPLICIT_RESTRICTION_VIOLATION",
          validator: "preference",
          severity: restriction.priority === "hard" ? "BLOCK" : "WARNING",
          scope: "cart",
          message: `Restaurant cuisine '${input.restaurant.cuisine}' violates restriction excluding '${restriction.value}'.`,
          evidence: { restrictionId: restriction.id, restrictionType: restriction.type },
        };
        if (restriction.priority === "hard") {
          hasHardBlock = true;
          findings.push(finding);
        } else {
          warnings.push(finding);
        }
      }
      continue;
    }

    if (
      restriction.type === "exclude_dish_keyword" ||
      restriction.type === "exclude_ingredient"
    ) {
      for (const item of input.items) {
        if (!item.dish) continue;
        if (item.dish.name.toLowerCase().includes(target)) {
          const finding: Finding = {
            code: "EXPLICIT_RESTRICTION_VIOLATION",
            validator: "preference",
            severity: restriction.priority === "hard" ? "BLOCK" : "WARNING",
            scope: "dish",
            dishId: item.dish.id,
            dishName: item.dish.name,
            message: `Dish '${item.dish.name}' (${item.dish.id}) matches excluded term '${restriction.value}'.`,
            evidence: { restrictionId: restriction.id, restrictionType: restriction.type },
          };
          if (restriction.priority === "hard") {
            hasHardBlock = true;
            findings.push(finding);
          } else {
            warnings.push(finding);
          }
        }
      }
    }
  }

  // Surface unresolved ledger conflicts as warnings
  for (const conflict of ledger.conflicts) {
    warnings.push({
      code: "CONSTRAINT_CONFLICT_PRESERVED",
      validator: "preference",
      severity: "WARNING",
      scope: "cart",
      message: conflict.reason,
      evidence: {
        field: conflict.field,
        existingValue: conflict.existingValue,
        requestedValue: conflict.requestedValue,
        resolution: conflict.resolution,
      },
    });
  }

  const status: AssuranceStatus = hasHardBlock ? "BLOCK" : "PASS";

  return {
    validator: "preference",
    status,
    isSafetyCritical: false,
    summary:
      status === "BLOCK"
        ? "One or more hard preference restrictions were violated."
        : warnings.length > 0
          ? `Hard preferences passed with ${warnings.length} soft preference warning(s).`
          : "All preferences satisfied.",
    findings,
    warnings,
    evidence: {
      preferredCuisines: ledger.preferredCuisines,
      cuisinePriority: ledger.cuisinePriority,
      spicePreference: ledger.spicePreference,
      explicitRestrictionsCount: ledger.explicitRestrictions.length,
      conflictsCount: ledger.conflicts.length,
    },
  };
}
