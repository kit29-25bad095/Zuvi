import {
  BASE_DELIVERY_FEE_INR,
  FREE_DELIVERY_THRESHOLD_INR,
  calculateDeliveryFee,
  calculateDistanceKm,
  isValidLatitude,
  isValidLongitude,
} from "../engine/assurance-policy.js";
import type {
  AssuranceEvaluationInput,
  Finding,
  PricingSnapshot,
  ValidatorResult,
} from "../types/assurance.types.js";

export function computeAuthoritativePricing(
  input: AssuranceEvaluationInput,
): PricingSnapshot {
  let subtotal = 0;
  for (const item of input.items) {
    if (
      item.dish &&
      typeof item.dish.price === "number" &&
      Number.isFinite(item.dish.price) &&
      item.dish.price >= 0 &&
      item.quantity > 0
    ) {
      subtotal += item.dish.price * item.quantity;
    }
  }

  let distanceKm: number | null = null;
  if (
    input.restaurant &&
    input.address &&
    isValidLatitude(input.restaurant.lat) &&
    isValidLongitude(input.restaurant.lng) &&
    isValidLatitude(input.address.latitude) &&
    isValidLongitude(input.address.longitude)
  ) {
    distanceKm = calculateDistanceKm(
      input.restaurant.lat,
      input.restaurant.lng,
      input.address.latitude,
      input.address.longitude,
    );
  }

  const deliveryFee =
    subtotal >= FREE_DELIVERY_THRESHOLD_INR
      ? 0
      : distanceKm !== null
        ? calculateDeliveryFee(subtotal, distanceKm)
        : BASE_DELIVERY_FEE_INR;

  const extraCharges = 0;
  const total = subtotal + deliveryFee + extraCharges;

  return {
    subtotal,
    deliveryFee,
    extraCharges,
    total,
    currency: "INR",
    distanceKm,
    freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD_INR,
    baseDeliveryFee: BASE_DELIVERY_FEE_INR,
  };
}

export function validateBudget(
  input: AssuranceEvaluationInput,
  pricing: PricingSnapshot = computeAuthoritativePricing(input),
): ValidatorResult {
  const findings: Finding[] = [];
  const warnings: Finding[] = [];
  const maxBudget = input.ledger.maxBudget;

  if (input.items.length === 0) {
    return {
      validator: "budget",
      status: "BLOCK",
      isSafetyCritical: false,
      summary: "Cannot validate budget for an empty cart.",
      findings: [
        {
          code: "CART_EMPTY",
          validator: "budget",
          severity: "BLOCK",
          scope: "cart",
          message: "No items present to compute authoritative order total.",
        },
      ],
      warnings,
      evidence: { maxBudget, pricing },
    };
  }

  // Flag untrusted client-supplied price tampering (never use claimed price for math).
  for (const item of input.items) {
    const claimed = item.claimedUnitPrice ?? item.dish?.claimedPrice;
    if (
      item.dish &&
      claimed !== undefined &&
      Number.isFinite(claimed) &&
      claimed !== item.dish.price
    ) {
      findings.push({
        code: "CLIENT_PRICE_MISMATCH",
        validator: "budget",
        severity: "BLOCK",
        scope: "dish",
        dishId: item.dish.id,
        dishName: item.dish.name,
        message: `Client-supplied price (₹${claimed}) does not match authoritative database price (₹${item.dish.price}).`,
        evidence: { claimedPrice: claimed, authoritativePrice: item.dish.price },
      });
    }
  }

  if (findings.length > 0) {
    return {
      validator: "budget",
      status: "BLOCK",
      isSafetyCritical: true,
      summary: "Untrusted price mismatch detected against authoritative catalogue prices.",
      findings,
      warnings,
      evidence: { maxBudget, ...pricing },
    };
  }

  if (
    pricing.distanceKm === null &&
    pricing.subtotal < FREE_DELIVERY_THRESHOLD_INR
  ) {
    if (maxBudget !== null) {
      return {
        validator: "budget",
        status: "UNCERTAIN",
        isSafetyCritical: false,
        summary:
          "Delivery fee cannot be finalized without valid delivery/restaurant coordinates.",
        findings: [
          {
            code: "DELIVERY_FEE_ESTIMATE_INCOMPLETE",
            validator: "budget",
            severity: "UNCERTAIN",
            scope: "cart",
            message:
              "Missing valid coordinates prevented exact distance-based delivery fee calculation.",
          },
        ],
        warnings,
        evidence: { maxBudget, ...pricing },
      };
    }
    warnings.push({
      code: "DELIVERY_FEE_ESTIMATED",
      validator: "budget",
      severity: "WARNING",
      scope: "cart",
      message: "Using base delivery fee because delivery coordinates are missing.",
    });
  }

  if (maxBudget !== null && pricing.total > maxBudget) {
    return {
      validator: "budget",
      status: "BLOCK",
      isSafetyCritical: false,
      summary: `Order total (₹${pricing.total}) exceeds maximum budget of ₹${maxBudget}.`,
      findings: [
        {
          code: "BUDGET_EXCEEDED",
          validator: "budget",
          severity: "BLOCK",
          scope: "cart",
          message: `Order total (₹${pricing.total} = ₹${pricing.subtotal} subtotal + ₹${pricing.deliveryFee} delivery fee) exceeds budget limit of ₹${maxBudget}.`,
          evidence: {
            maxBudget,
            subtotal: pricing.subtotal,
            deliveryFee: pricing.deliveryFee,
            total: pricing.total,
            excess: pricing.total - maxBudget,
          },
        },
      ],
      warnings,
      evidence: { maxBudget, ...pricing },
    };
  }

  return {
    validator: "budget",
    status: "PASS",
    isSafetyCritical: false,
    summary:
      maxBudget === null
        ? `Authoritative total is ₹${pricing.total} (no budget cap set).`
        : `Authoritative total (₹${pricing.total}) is within budget limit (₹${maxBudget}).`,
    findings,
    warnings,
    evidence: {
      maxBudget,
      subtotal: pricing.subtotal,
      deliveryFee: pricing.deliveryFee,
      extraCharges: pricing.extraCharges,
      total: pricing.total,
      distanceKm: pricing.distanceKm,
    },
  };
}
