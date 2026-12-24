import {
  HIGH_VALUE_THRESHOLD_INR,
  MEDICAL_DISCLAIMER,
  ORDER_ASSURANCE_ENGINE_VERSION,
} from "./assurance-policy.js";
import type {
  AssuranceEvaluationInput,
  AssuranceReport,
  AssuranceStatus,
  Finding,
  ValidatorName,
  ValidatorResult,
} from "../types/assurance.types.js";
import { validateDiet } from "../validators/diet.validator.js";
import { validateAllergens } from "../validators/allergen.validator.js";
import {
  computeAuthoritativePricing,
  validateBudget,
} from "../validators/budget.validator.js";
import {
  computeAuthoritativeEta,
  validateEta,
} from "../validators/eta.validator.js";
import { validatePreferences } from "../validators/preference.validator.js";
import { validateCatalogueIntegrity } from "../validators/catalogue.validator.js";

/**
 * Runs all six independent deterministic validators and produces the
 * authoritative AssuranceReport. LLM outputs must NEVER override this decision.
 */
export function evaluateOrderAssurance(
  input: AssuranceEvaluationInput,
): AssuranceReport {
  const evaluatedAt = input.evaluatedAt ?? new Date().toISOString();
  const pricing = computeAuthoritativePricing(input);
  const eta = computeAuthoritativeEta(input);

  const validators: Record<ValidatorName, ValidatorResult> = {
    catalogue: validateCatalogueIntegrity(input),
    diet: validateDiet(input),
    allergen: validateAllergens(input),
    budget: validateBudget(input, pricing),
    eta: validateEta(input, eta),
    preference: validatePreferences(input),
  };

  const allResults = Object.values(validators);
  const dishFindings: Finding[] = [];
  const cartFindings: Finding[] = [];
  const warnings: Finding[] = [];
  const blockingReasons: string[] = [];
  const uncertaintyReasons: string[] = [];

  let hasBlock = false;
  let hasUncertain = false;

  for (const result of allResults) {
    if (result.status === "BLOCK") {
      hasBlock = true;
    } else if (result.status === "UNCERTAIN") {
      hasUncertain = true;
    }

    for (const finding of result.findings) {
      if (finding.scope === "dish") {
        dishFindings.push(finding);
      } else {
        cartFindings.push(finding);
      }
      if (finding.severity === "BLOCK") {
        blockingReasons.push(finding.message);
      } else if (finding.severity === "UNCERTAIN") {
        uncertaintyReasons.push(finding.message);
      }
    }

    for (const warning of result.warnings) {
      warnings.push(warning);
    }
  }

  // Overall decision policy:
  // 1. Any BLOCK -> overall BLOCK.
  // 2. Otherwise any UNCERTAIN -> overall UNCERTAIN.
  // 3. PASS only when all validators pass.
  const overallStatus: AssuranceStatus = hasBlock
    ? "BLOCK"
    : hasUncertain
      ? "UNCERTAIN"
      : "PASS";

  const missingMetadataCount = Number(
    validators.allergen.evidence.missingMetadataCount ?? 0,
  );
  const hasUncertainAllergenMetadata = missingMetadataCount > 0;
  const requiresExtraConfirmation = pricing.total > HIGH_VALUE_THRESHOLD_INR;

  if (requiresExtraConfirmation) {
    warnings.push({
      code: "HIGH_VALUE_ORDER_EXTRA_CONFIRMATION",
      validator: "budget",
      severity: "WARNING",
      scope: "cart",
      message: `Order total (₹${pricing.total}) exceeds ₹${HIGH_VALUE_THRESHOLD_INR}; additional explicit confirmation is required.`,
      evidence: {
        total: pricing.total,
        highValueThreshold: HIGH_VALUE_THRESHOLD_INR,
      },
    });
  }

  return {
    engineVersion: ORDER_ASSURANCE_ENGINE_VERSION,
    evaluatedAt,
    overallStatus,
    canConfirm: overallStatus === "PASS",
    validators,
    dishFindings,
    cartFindings,
    warnings,
    blockingReasons,
    uncertaintyReasons,
    pricing,
    eta,
    requiresExtraConfirmation,
    highValueThreshold: HIGH_VALUE_THRESHOLD_INR,
    hasUncertainAllergenMetadata,
    constraintSummary: {
      ledgerVersion: input.ledger.ledgerVersion ?? 1,
      diet: input.ledger.diet,
      jainRequired: input.ledger.jainRequired,
      declaredAllergens: input.ledger.declaredAllergens,
      maxBudget: input.ledger.maxBudget,
      maxDeliveryMinutes: input.ledger.maxDeliveryMinutes,
      preferredCuisines: input.ledger.preferredCuisines,
      spicePreference: input.ledger.spicePreference,
      explicitRestrictionsCount: input.ledger.explicitRestrictions.length,
      conflictsCount: input.ledger.conflicts.length,
    },
    disclaimer: MEDICAL_DISCLAIMER,
  };
}
