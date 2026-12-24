import {
  calculateDistanceKm,
  estimateDeliveryEta,
  isValidCoordinate,
  isValidLatitude,
  isValidLongitude,
} from "../engine/assurance-policy.js";
import type {
  AssuranceEvaluationInput,
  EtaSnapshot,
  Finding,
  ValidatorResult,
} from "../types/assurance.types.js";

const DEFAULT_ETA_NOTE =
  "Estimated delivery time based on preparation time and straight-line distance; not live driver tracking.";

export function computeAuthoritativeEta(
  input: AssuranceEvaluationInput,
): EtaSnapshot {
  if (input.items.length === 0) {
    return {
      estimatedMinutes: null,
      maxPrepMinutes: null,
      estimatedTravelMinutes: null,
      distanceKm: null,
      isEstimate: true,
      note: "No items available to estimate ETA.",
    };
  }

  let maxPrepMinutes: number | null = null;
  for (const item of input.items) {
    if (
      item.dish &&
      typeof item.dish.prepMinutes === "number" &&
      Number.isFinite(item.dish.prepMinutes) &&
      item.dish.prepMinutes >= 0
    ) {
      maxPrepMinutes =
        maxPrepMinutes === null
          ? item.dish.prepMinutes
          : Math.max(maxPrepMinutes, item.dish.prepMinutes);
    }
  }

  if (
    maxPrepMinutes === null ||
    !input.restaurant ||
    !input.address ||
    !isValidLatitude(input.restaurant.lat) ||
    !isValidLongitude(input.restaurant.lng) ||
    !isValidLatitude(input.address.latitude) ||
    !isValidLongitude(input.address.longitude)
  ) {
    return {
      estimatedMinutes: null,
      maxPrepMinutes,
      estimatedTravelMinutes: null,
      distanceKm: null,
      isEstimate: true,
      note: "Missing valid preparation time or coordinates; ETA cannot be estimated reliably.",
    };
  }

  const distanceKm = calculateDistanceKm(
    input.restaurant.lat,
    input.restaurant.lng,
    input.address.latitude,
    input.address.longitude,
  );
  return estimateDeliveryEta(maxPrepMinutes, distanceKm);
}

export function validateEta(
  input: AssuranceEvaluationInput,
  eta: EtaSnapshot = computeAuthoritativeEta(input),
): ValidatorResult {
  const findings: Finding[] = [];
  const warnings: Finding[] = [];
  const maxDeliveryMinutes = input.ledger.maxDeliveryMinutes;

  if (eta.estimatedMinutes === null) {
    return {
      validator: "eta",
      status: "UNCERTAIN",
      isSafetyCritical: maxDeliveryMinutes !== null,
      summary: "ETA could not be reliably estimated due to missing location or prep-time data.",
      findings: [
        {
          code: "ETA_INPUT_MISSING",
          validator: "eta",
          severity: "UNCERTAIN",
          scope: "cart",
          message: eta.note || DEFAULT_ETA_NOTE,
          evidence: {
            maxDeliveryMinutes,
            hasRestaurantCoords: Boolean(
              input.restaurant &&
                isValidCoordinate(input.restaurant.lat, input.restaurant.lng),
            ),
            hasAddressCoords: Boolean(
              input.address &&
                isValidCoordinate(input.address.latitude, input.address.longitude),
            ),
            maxPrepMinutes: eta.maxPrepMinutes,
          },
        },
      ],
      warnings,
      evidence: { maxDeliveryMinutes, ...eta },
    };
  }

  if (
    maxDeliveryMinutes !== null &&
    eta.estimatedMinutes > maxDeliveryMinutes
  ) {
    return {
      validator: "eta",
      status: "BLOCK",
      isSafetyCritical: false,
      summary: `Estimated delivery time (${eta.estimatedMinutes} min) exceeds limit of ${maxDeliveryMinutes} min.`,
      findings: [
        {
          code: "ETA_EXCEEDED",
          validator: "eta",
          severity: "BLOCK",
          scope: "cart",
          message: `Estimated ETA (${eta.estimatedMinutes} min: ${eta.maxPrepMinutes} min prep + ${eta.estimatedTravelMinutes} min travel estimate over ${eta.distanceKm} km) exceeds your ${maxDeliveryMinutes}-minute limit.`,
          evidence: { maxDeliveryMinutes, ...eta },
        },
      ],
      warnings,
      evidence: { maxDeliveryMinutes, ...eta },
    };
  }

  return {
    validator: "eta",
    status: "PASS",
    isSafetyCritical: false,
    summary:
      maxDeliveryMinutes === null
        ? `Estimated delivery time is ${eta.estimatedMinutes} min (estimate only).`
        : `Estimated delivery time (${eta.estimatedMinutes} min) is within your ${maxDeliveryMinutes}-min limit.`,
    findings,
    warnings,
    evidence: { maxDeliveryMinutes, ...eta },
  };
}
