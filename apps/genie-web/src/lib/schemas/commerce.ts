import { z } from "zod";
import { uuidSchema, type DietType } from "./account";
import { dishIdSchema } from "./catalog";

export const cartQuantitySchema = z
  .number({ message: "Quantity must be a whole number." })
  .int("Quantity must be a whole number.")
  .min(1, "Quantity must be at least 1.")
  .max(99, "Quantity cannot exceed 99.");

export const addCartItemSchema = z
  .object({
    dishId: dishIdSchema,
    quantity: cartQuantitySchema,
  })
  .strict();

export const updateCartItemSchema = z
  .object({
    quantity: cartQuantitySchema,
  })
  .strict();

export const createPreviewSchema = z
  .object({
    addressId: uuidSchema.optional(),
  })
  .strict();

export const confirmOrderSchema = z
  .object({
    confirmationId: z
      .string({ message: "confirmationId is required." })
      .trim()
      .min(1, "confirmationId is required.")
      .max(128, "confirmationId is too long."),
    extraConfirmed: z.boolean().optional(),
  })
  .strict();

export const passportIdSchema = z
  .string()
  .trim()
  .min(1, "passportId is required.")
  .max(64, "passportId is too long.")
  .regex(/^[A-Za-z0-9_-]+$/, "Invalid passport ID.");

export type AssuranceStatus = "PASS" | "BLOCK" | "UNCERTAIN";
export type ValidatorName =
  | "diet"
  | "allergen"
  | "budget"
  | "eta"
  | "preference"
  | "catalogue";
export type AllergenMetadataStatus = "DECLARED" | "MISSING";

export interface CartRestaurantInfo {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  openHours: string;
  isOpen: boolean;
  priceBand: number;
  lat: number;
  lng: number;
}

export interface CartItemView {
  id: string;
  dishId: string;
  name: string;
  vegType: string;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  allergenMetadataStatus: AllergenMetadataStatus;
  prepMinutes: number;
  rating: number;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface CartView {
  cartId: string | null;
  status: "active" | "empty";
  restaurant: CartRestaurantInfo | null;
  items: CartItemView[];
  lineItemCount: number;
  itemCount: number;
  subtotal: number;
  currency: "INR";
  maxPrepMinutes: number;
  hasUncertainAllergenMetadata: boolean;
  allergenSafetyNote?: string;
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
  constraintSummary: {
    ledgerVersion: number;
    diet: DietType | string;
    jainRequired: boolean;
    declaredAllergens: string[];
    maxBudget: number | null;
    maxDeliveryMinutes: number | null;
    preferredCuisines: string[];
    spicePreference: { min?: number; max?: number; priority: string } | null;
    explicitRestrictionsCount: number;
    conflictsCount: number;
  };
  blockingReasons: string[];
  uncertaintyReasons: string[];
  warnings: Finding[];
  requiresExtraConfirmation: boolean;
  highValueThreshold: number;
  hasUncertainAllergenMetadata: boolean;
  snapshotHash: string;
  disclaimer: string;
}

export interface CartSnapshotRecord {
  version: 2;
  snapshotHash: string;
  cartId: string;
  restaurant: CartRestaurantInfo;
  address: {
    id: string;
    label: string;
    addressLine: string;
    city: string;
    latitude: number;
    longitude: number;
  };
  items: Array<{
    dishId: string;
    dishName: string;
    vegType: string;
    jainFriendly: boolean;
    allergens: string[];
    allergenMetadataStatus: AllergenMetadataStatus;
    prepMinutes: number;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }>;
  lineItemCount: number;
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  total: number;
  currency: "INR";
  eta: {
    estimatedMinutes: number;
    maxPrepMinutes: number;
    estimatedTravelMinutes: number;
    distanceKm: number;
    isEstimate: true;
    note: string;
  };
}

export interface OrderPreviewResponse {
  id: string;
  cartId: string;
  confirmationId: string;
  passportId: string | null;
  status: "pending" | "confirmed" | "invalidated" | "expired" | string;
  canConfirm: boolean;
  requiresExtraConfirmation: boolean;
  expiresAt: string;
  confirmedAt: string | null;
  createdAt: string;
  snapshot: CartSnapshotRecord;
  assuranceReport: OrderAssurancePassport;
}

export interface ConfirmedOrderSummary {
  id: string;
  status: string;
  total?: number;
  totalAmount?: number;
  subtotal?: number;
  deliveryFee?: number;
  currency?: string;
  createdAt?: string;
  restaurantName?: string;
}

export interface ConfirmOrderResponse {
  success: true;
  order: ConfirmedOrderSummary;
  previewId: string;
  confirmationId: string;
  simulationNote: string;
}
