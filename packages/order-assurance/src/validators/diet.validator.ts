import type {
  AssuranceStatus,
  AssuranceEvaluationInput,
  DishCandidate,
  Finding,
  ValidatorResult,
} from "../types/assurance.types.js";
import type { DietType } from "../types/constraint.types.js";

const VALID_VEG_TYPES = new Set(["veg", "egg", "nonveg"]);

export interface SingleDishDietCheck {
  status: AssuranceStatus;
  code?: string;
  reason: string;
}

export function checkSingleDishDiet(
  dish: Pick<DishCandidate, "id" | "name" | "vegType" | "jainFriendly">,
  diet: DietType,
  jainRequired: boolean = diet === "jain",
): SingleDishDietCheck {
  const normalizedVegType =
    typeof dish.vegType === "string" ? dish.vegType.trim().toLowerCase() : "";

  if (!VALID_VEG_TYPES.has(normalizedVegType)) {
    return {
      status: "UNCERTAIN",
      code: "UNKNOWN_DIET_METADATA",
      reason: `Dish '${dish.name}' (${dish.id}) has missing or unknown dietary metadata ('${String(dish.vegType)}').`,
    };
  }

  const effectiveJain = diet === "jain" || jainRequired;

  if (effectiveJain) {
    if (typeof dish.jainFriendly !== "boolean") {
      return {
        status: "UNCERTAIN",
        code: "UNKNOWN_JAIN_METADATA",
        reason: `Dish '${dish.name}' (${dish.id}) has missing Jain-friendliness metadata.`,
      };
    }
    if (normalizedVegType !== "veg" || !dish.jainFriendly) {
      return {
        status: "BLOCK",
        code: "DIET_RESTRICTION",
        reason: `Dish '${dish.name}' (${dish.id}) is not verified as Jain-friendly vegetarian.`,
      };
    }
    return {
      status: "PASS",
      reason: `Dish '${dish.name}' (${dish.id}) matches Jain vegetarian requirement.`,
    };
  }

  switch (diet) {
    case "veg":
      if (normalizedVegType !== "veg") {
        return {
          status: "BLOCK",
          code: "DIET_RESTRICTION",
          reason: `Dish '${dish.name}' (${dish.id}) is '${normalizedVegType}' and does not match vegetarian diet.`,
        };
      }
      return {
        status: "PASS",
        reason: `Dish '${dish.name}' (${dish.id}) matches vegetarian diet.`,
      };

    case "eggetarian":
      if (normalizedVegType === "nonveg") {
        return {
          status: "BLOCK",
          code: "DIET_RESTRICTION",
          reason: `Dish '${dish.name}' (${dish.id}) is non-vegetarian and does not match eggetarian diet.`,
        };
      }
      return {
        status: "PASS",
        reason: `Dish '${dish.name}' (${dish.id}) matches eggetarian diet.`,
      };

    case "nonveg":
      return {
        status: "PASS",
        reason: `Dish '${dish.name}' (${dish.id}) is compatible with non-vegetarian diet.`,
      };
  }
}

export function validateDiet(input: AssuranceEvaluationInput): ValidatorResult {
  const findings: Finding[] = [];
  const warnings: Finding[] = [];
  let hasBlock = false;
  let hasUncertain = false;

  if (input.items.length === 0) {
    return {
      validator: "diet",
      status: "BLOCK",
      isSafetyCritical: true,
      summary: "Cannot validate dietary compliance for an empty cart.",
      findings: [
        {
          code: "CART_EMPTY",
          validator: "diet",
          severity: "BLOCK",
          scope: "cart",
          message: "No items present to validate dietary restrictions.",
        },
      ],
      warnings,
      evidence: { diet: input.ledger.diet, jainRequired: input.ledger.jainRequired, checkedItems: 0 },
    };
  }

  for (const item of input.items) {
    if (!item.dish) {
      hasUncertain = true;
      findings.push({
        code: "DISH_METADATA_MISSING",
        validator: "diet",
        severity: "UNCERTAIN",
        scope: "dish",
        dishId: item.dishId,
        message: `Dish '${item.dishId}' metadata is missing; dietary compliance cannot be verified.`,
      });
      continue;
    }

    const result = checkSingleDishDiet(
      item.dish,
      input.ledger.diet,
      input.ledger.jainRequired,
    );

    if (result.status === "BLOCK") {
      hasBlock = true;
      findings.push({
        code: result.code ?? "DIET_RESTRICTION",
        validator: "diet",
        severity: "BLOCK",
        scope: "dish",
        dishId: item.dish.id,
        dishName: item.dish.name,
        message: result.reason,
        evidence: {
          vegType: item.dish.vegType,
          jainFriendly: item.dish.jainFriendly,
          requiredDiet: input.ledger.diet,
          jainRequired: input.ledger.jainRequired,
        },
      });
    } else if (result.status === "UNCERTAIN") {
      hasUncertain = true;
      findings.push({
        code: result.code ?? "UNKNOWN_DIET_METADATA",
        validator: "diet",
        severity: "UNCERTAIN",
        scope: "dish",
        dishId: item.dish.id,
        dishName: item.dish.name,
        message: result.reason,
      });
    }
  }

  const status: AssuranceStatus = hasBlock
    ? "BLOCK"
    : hasUncertain
      ? "UNCERTAIN"
      : "PASS";

  return {
    validator: "diet",
    status,
    isSafetyCritical: true,
    summary:
      status === "PASS"
        ? `All ${input.items.length} item(s) satisfy the '${input.ledger.diet}' dietary constraint.`
        : status === "BLOCK"
          ? "One or more items violate dietary restrictions."
          : "Dietary compliance could not be verified for one or more items.",
    findings,
    warnings,
    evidence: {
      diet: input.ledger.diet,
      jainRequired: input.ledger.jainRequired,
      checkedItems: input.items.length,
    },
  };
}
