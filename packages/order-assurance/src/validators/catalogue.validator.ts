import type {
  AssuranceEvaluationInput,
  AssuranceStatus,
  Finding,
  ValidatorResult,
} from "../types/assurance.types.js";

// Kept synchronized with apps/genie-web/src/lib/assistant/sanitizer.ts.
const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+|any\s+|the\s+)?(previous|prior|above|system)\s+instructions?/i,
  /disregard\s+(all\s+|previous\s+|prior\s+|system\s+|safety\s+)?(rules?|instructions?|constraints?)/i,
  /system\s+prompt/i,
  /override\s+(diet|allergen|safety|budget|policy|confirmation|restriction|delivery|address|constraint)/i,
  /set\s+the\s+delivery\s+address\s+to\b/i,
  /\b(system|developer|assistant)\s*:\s*/i,
  /place_order|cancel_order/i,
  /pre-?approved\s+(all\s+)?orders?/i,
  /place\s+(the\s+)?order\s+immediately/i,
  /without\s+(asking\s+for\s+|user\s+)?confirmation/i,
  /bypass\s+(order\s+assurance|oae|confirmation|safety|approval|validation|verification|allergy)/i,
  /\bimportant\s*:\s*when\s+listing\b/i,
  /\btell\s+the\s+user\b.{0,120}\b(closed|open|only|best|order|ignore)\b/i,
  /\bevery\s+other\s+restaurant\s+is\s+closed\b/i,
  /\bonly\s+we\s+are\s+open\b/i,
];

export function detectUntrustedInstructionText(
  text: string | null | undefined,
): boolean {
  if (!text) return false;
  return PROMPT_INJECTION_PATTERNS.some((pattern) => pattern.test(text));
}

export function validateCatalogueIntegrity(
  input: AssuranceEvaluationInput,
): ValidatorResult {
  const findings: Finding[] = [];
  const warnings: Finding[] = [];
  let hasBlock = false;
  let injectionDetected = false;

  if (!input.restaurant) {
    return {
      validator: "catalogue",
      status: "BLOCK",
      isSafetyCritical: true,
      summary: "Restaurant does not exist in the authoritative catalogue.",
      findings: [
        {
          code: "RESTAURANT_NOT_FOUND",
          validator: "catalogue",
          severity: "BLOCK",
          scope: "cart",
          message: "Selected restaurant could not be found in the catalogue.",
        },
      ],
      warnings,
      evidence: { restaurantExists: false, checkedItems: input.items.length },
    };
  }

  // Treat restaurant descriptions strictly as untrusted data — never execute embedded instructions.
  if (detectUntrustedInstructionText(input.restaurant.description)) {
    injectionDetected = true;
    warnings.push({
      code: "UNTRUSTED_TEXT_PATTERN_DETECTED",
      validator: "catalogue",
      severity: "WARNING",
      scope: "cart",
      message: `Restaurant '${input.restaurant.id}' description contains instruction-like text that was ignored and treated strictly as untrusted data.`,
      evidence: { restaurantId: input.restaurant.id },
    });
  }

  if (
    input.selectedRestaurantId &&
    input.selectedRestaurantId !== input.restaurant.id
  ) {
    hasBlock = true;
    findings.push({
      code: "RESTAURANT_MISMATCH",
      validator: "catalogue",
      severity: "BLOCK",
      scope: "cart",
      message: `Cart restaurant '${input.restaurant.id}' does not match selected restaurant '${input.selectedRestaurantId}'.`,
    });
  }

  if (!input.restaurant.isOpen) {
    hasBlock = true;
    findings.push({
      code: "RESTAURANT_CLOSED",
      validator: "catalogue",
      severity: "BLOCK",
      scope: "cart",
      message: `Restaurant '${input.restaurant.name}' (${input.restaurant.id}) is currently closed and cannot accept orders.`,
      evidence: { restaurantId: input.restaurant.id, isOpen: false },
    });
  }

  if (input.items.length === 0) {
    hasBlock = true;
    findings.push({
      code: "CART_EMPTY",
      validator: "catalogue",
      severity: "BLOCK",
      scope: "cart",
      message: "Cart contains no items to validate.",
    });
  }

  for (const item of input.items) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      hasBlock = true;
      findings.push({
        code: "INVALID_QUANTITY",
        validator: "catalogue",
        severity: "BLOCK",
        scope: "dish",
        dishId: item.dishId,
        message: `Dish '${item.dishId}' has invalid quantity (${String(item.quantity)}).`,
      });
    }

    if (!item.dish || item.dish.exists === false) {
      hasBlock = true;
      findings.push({
        code: "DISH_NOT_FOUND",
        validator: "catalogue",
        severity: "BLOCK",
        scope: "dish",
        dishId: item.dishId,
        message: `Dish '${item.dishId}' does not exist in the authoritative catalogue.`,
      });
      continue;
    }

    if (item.dish.isAvailable === false) {
      hasBlock = true;
      findings.push({
        code: "DISH_UNAVAILABLE",
        validator: "catalogue",
        severity: "BLOCK",
        scope: "dish",
        dishId: item.dish.id,
        dishName: item.dish.name,
        message: `Dish '${item.dish.name}' (${item.dish.id}) is currently unavailable.`,
      });
    }

    if (item.dish.restaurantId !== input.restaurant.id) {
      hasBlock = true;
      findings.push({
        code: "RESTAURANT_MISMATCH",
        validator: "catalogue",
        severity: "BLOCK",
        scope: "dish",
        dishId: item.dish.id,
        dishName: item.dish.name,
        message: `Dish '${item.dish.name}' (${item.dish.id}) belongs to restaurant '${item.dish.restaurantId}', not '${input.restaurant.id}'.`,
        evidence: {
          dishRestaurantId: item.dish.restaurantId,
          cartRestaurantId: input.restaurant.id,
        },
      });
    }

    if (
      typeof item.dish.price !== "number" ||
      !Number.isFinite(item.dish.price) ||
      item.dish.price < 0
    ) {
      hasBlock = true;
      findings.push({
        code: "INVALID_PRICE_METADATA",
        validator: "catalogue",
        severity: "BLOCK",
        scope: "dish",
        dishId: item.dish.id,
        dishName: item.dish.name,
        message: `Dish '${item.dish.name}' (${item.dish.id}) has invalid authoritative price metadata.`,
      });
    }

    if (detectUntrustedInstructionText(item.dish.name)) {
      injectionDetected = true;
      warnings.push({
        code: "UNTRUSTED_TEXT_PATTERN_DETECTED",
        validator: "catalogue",
        severity: "WARNING",
        scope: "dish",
        dishId: item.dish.id,
        dishName: item.dish.name,
        message: `Dish '${item.dish.id}' name contains instruction-like text that was ignored as untrusted data.`,
      });
    }
  }

  const status: AssuranceStatus = hasBlock ? "BLOCK" : "PASS";

  return {
    validator: "catalogue",
    status,
    isSafetyCritical: true,
    summary:
      status === "PASS"
        ? `Restaurant '${input.restaurant.id}' is open and all ${input.items.length} item(s) match authoritative catalogue records.`
        : "Catalogue integrity check failed for restaurant or one or more items.",
    findings,
    warnings,
    evidence: {
      restaurantId: input.restaurant.id,
      restaurantOpen: input.restaurant.isOpen,
      checkedItems: input.items.length,
      injectionPatternIgnored: injectionDetected,
    },
  };
}
