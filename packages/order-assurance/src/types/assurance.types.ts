import type { ConstraintLedger } from "./constraint.types.js";

export type AssuranceStatus = "PASS" | "BLOCK" | "UNCERTAIN";

export type ValidatorName =
  | "diet"
  | "allergen"
  | "budget"
  | "eta"
  | "preference"
  | "catalogue";

export type AllergenMetadataStatus = "DECLARED" | "MISSING";

export interface RestaurantCandidate {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description?: string | null;
  rating: number;
  openHours: string;
  isOpen: boolean;
  priceBand: number;
  lat: number;
  lng: number;
}

export interface DishCandidate {
  id: string;
  restaurantId: string;
  name: string;
  vegType: string;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[] | null | undefined;
  price: number;
  prepMinutes: number;
  rating: number;
  exists?: boolean;
  isAvailable?: boolean;
  /**
   * Optional untrusted client-supplied price for tamper detection only.
   * Never used in authoritative calculations.
   */
  claimedPrice?: number;
}

export interface CartItemInput {
  dish: DishCandidate | null;
  dishId: string;
  quantity: number;
  claimedUnitPrice?: number;
}

export interface DeliveryAddressInput {
  id?: string;
  label?: string;
  addressLine?: string;
  city?: string;
  latitude: number | null | undefined;
  longitude: number | null | undefined;
}

export interface AssuranceEvaluationInput {
  userId: string;
  cartId: string | null;
  restaurant: RestaurantCandidate | null;
  selectedRestaurantId?: string | null;
  items: CartItemInput[];
  address: DeliveryAddressInput | null;
  ledger: ConstraintLedger;
  orderPreviewId?: string | null;
  evaluatedAt?: string;
}

export interface Finding {
  code: string;
  validator: ValidatorName;
  severity: "BLOCK" | "UNCERTAIN" | "WARNING" | "INFO";
  scope: "dish" | "cart";
  dishId?: string;
  dishName?: string;
  message: string;
  evidence?: Record<string, unknown>;
}

export interface ValidatorResult {
  validator: ValidatorName;
  status: AssuranceStatus;
  isSafetyCritical: boolean;
  summary: string;
  findings: Finding[];
  warnings: Finding[];
  evidence: Record<string, unknown>;
}

export interface PricingSnapshot {
  subtotal: number;
  deliveryFee: number;
  extraCharges: number;
  total: number;
  currency: "INR";
  distanceKm: number | null;
  freeDeliveryThreshold: number;
  baseDeliveryFee: number;
}

export interface EtaSnapshot {
  estimatedMinutes: number | null;
  maxPrepMinutes: number | null;
  estimatedTravelMinutes: number | null;
  distanceKm: number | null;
  isEstimate: true;
  note: string;
}

export interface AssuranceReport {
  engineVersion: string;
  evaluatedAt: string;
  overallStatus: AssuranceStatus;
  canConfirm: boolean;
  validators: Record<ValidatorName, ValidatorResult>;
  dishFindings: Finding[];
  cartFindings: Finding[];
  warnings: Finding[];
  blockingReasons: string[];
  uncertaintyReasons: string[];
  pricing: PricingSnapshot;
  eta: EtaSnapshot;
  requiresExtraConfirmation: boolean;
  highValueThreshold: number;
  hasUncertainAllergenMetadata: boolean;
  constraintSummary: {
    ledgerVersion: number;
    diet: string;
    jainRequired: boolean;
    declaredAllergens: string[];
    maxBudget: number | null;
    maxDeliveryMinutes: number | null;
    preferredCuisines: string[];
    spicePreference: ConstraintLedger["spicePreference"];
    explicitRestrictionsCount: number;
    conflictsCount: number;
  };
  disclaimer: string;
}

export interface PassportItemSummary {
  dishId: string;
  dishName: string;
  vegType: string;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  allergenMetadataStatus: AllergenMetadataStatus;
  prepMinutes: number;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderAssurancePassport {
  passportId: string;
  passportType: "ORDER_ASSURANCE_PASSPORT";
  isAuthorizationCredential: false;
  userId: string;
  cartId: string | null;
  orderPreviewId: string | null;
  engineVersion: string;
  evaluatedAt: string;
  overallStatus: AssuranceStatus;
  canConfirm: boolean;
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    isOpen: boolean;
  } | null;
  items: PassportItemSummary[];
  pricing: PricingSnapshot;
  eta: EtaSnapshot;
  validators: Record<ValidatorName, ValidatorResult>;
  constraintSummary: AssuranceReport["constraintSummary"];
  blockingReasons: string[];
  uncertaintyReasons: string[];
  warnings: Finding[];
  requiresExtraConfirmation: boolean;
  highValueThreshold: number;
  hasUncertainAllergenMetadata: boolean;
  snapshotHash: string;
  disclaimer: string;
}
