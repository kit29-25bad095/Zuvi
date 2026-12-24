export const ORDER_ASSURANCE_ENGINE_VERSION = "1.0.0";

export const HIGH_VALUE_THRESHOLD_INR = 2000;
export const FREE_DELIVERY_THRESHOLD_INR = 500;
export const BASE_DELIVERY_FEE_INR = 30;
export const PER_KM_FEE_AFTER_3KM_INR = 5;
export const MAX_DELIVERY_FEE_INR = 80;
export const ESTIMATED_MINUTES_PER_KM = 4; // ~15 km/h urban estimate (not live traffic)
export const MIN_TRAVEL_MINUTES = 8;

export const MEDICAL_DISCLAIMER =
  "Order assurance checks rely on catalogue metadata and deterministic rules. They are not medical advice or a guarantee against cross-contamination.";

export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((earthRadiusKm * c).toFixed(2));
}

export function calculateDeliveryFee(
  subtotal: number,
  distanceKm: number,
): number {
  if (subtotal >= FREE_DELIVERY_THRESHOLD_INR) {
    return 0;
  }
  const extraKm = Math.max(0, Math.ceil(distanceKm - 3));
  return Math.min(
    MAX_DELIVERY_FEE_INR,
    BASE_DELIVERY_FEE_INR + extraKm * PER_KM_FEE_AFTER_3KM_INR,
  );
}

export function estimateDeliveryEta(
  maxPrepMinutes: number,
  distanceKm: number,
): {
  estimatedMinutes: number;
  maxPrepMinutes: number;
  estimatedTravelMinutes: number;
  distanceKm: number;
  isEstimate: true;
  note: string;
} {
  const estimatedTravelMinutes = Math.max(
    MIN_TRAVEL_MINUTES,
    Math.ceil(distanceKm * ESTIMATED_MINUTES_PER_KM),
  );
  return {
    estimatedMinutes: maxPrepMinutes + estimatedTravelMinutes,
    maxPrepMinutes,
    estimatedTravelMinutes,
    distanceKm,
    isEstimate: true,
    note: "Estimated delivery time based on preparation time and straight-line distance; actual delivery time may vary.",
  };
}

export function isValidLatitude(
  lat: number | null | undefined,
): lat is number {
  return typeof lat === "number" && Number.isFinite(lat) && lat >= -90 && lat <= 90;
}

export function isValidLongitude(
  lng: number | null | undefined,
): lng is number {
  return typeof lng === "number" && Number.isFinite(lng) && lng >= -180 && lng <= 180;
}

export function isValidCoordinate(
  lat: number | null | undefined,
  lng: number | null | undefined,
): boolean {
  return isValidLatitude(lat) && isValidLongitude(lng);
}
