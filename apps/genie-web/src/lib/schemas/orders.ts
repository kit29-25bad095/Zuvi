import { z } from "zod";
import { extractQueryRecord } from "./catalog";

export const ORDER_STATUS_VALUES = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
] as const;

export type KnownOrderStatus = (typeof ORDER_STATUS_VALUES)[number];

export const ORDER_LIFECYCLE_STAGES: readonly KnownOrderStatus[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
] as const;

export const ORDER_STATUS_LABELS: Record<KnownOrderStatus, string> = {
  PLACED: "Placed",
  ACCEPTED: "Accepted",
  PREPARING: "Preparing",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export function getOrderStatusLabel(status: string): string {
  const upper = status.toUpperCase() as KnownOrderStatus;
  if (upper in ORDER_STATUS_LABELS) {
    return ORDER_STATUS_LABELS[upper];
  }
  return status.replaceAll("_", " ").trim() || "Unknown";
}

export function isKnownLifecycleStage(status: string): status is KnownOrderStatus {
  return (ORDER_LIFECYCLE_STAGES as readonly string[]).includes(status.toUpperCase());
}

export const orderStatusFilterSchema = z
  .string()
  .trim()
  .toUpperCase()
  .pipe(z.enum(ORDER_STATUS_VALUES));

export const listOrdersQuerySchema = z
  .object({
    status: orderStatusFilterSchema.optional(),
    page: z
      .string()
      .trim()
      .regex(/^\d+$/, "page must be a positive integer.")
      .transform((v) => Number.parseInt(v, 10))
      .refine((n) => n >= 1 && n <= 1000, "page must be between 1 and 1000.")
      .optional(),
    limit: z
      .string()
      .trim()
      .regex(/^\d+$/, "limit must be a positive integer.")
      .transform((v) => Number.parseInt(v, 10))
      .refine((n) => n >= 1 && n <= 100, "limit must be between 1 and 100.")
      .optional(),
  })
  .strict();

export { extractQueryRecord };

export interface OrderListItem {
  id: string;
  status: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  currency: "INR";
  itemCount: number;
  restaurant: {
    id: string;
    name: string;
    city: string;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderListResponse {
  success: true;
  count: number;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore: boolean;
  filters?: { status?: string };
  orders: OrderListItem[];
}

export interface OrderSnapshotItem {
  id: string;
  dishId: string;
  dishNameSnapshot: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderDetailRecord {
  id: string;
  status: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  currency: "INR";
  itemCount: number;
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    rating: number;
  } | null;
  address: {
    id: string;
    label: string;
    addressLine: string;
    city: string;
    latitude: number;
    longitude: number;
  };
  items: OrderSnapshotItem[];
  createdAt: string;
  updatedAt: string;
}

export interface OrderTrackingInfo {
  currentStage: string;
  stageIndex: number;
  totalStages: number;
  stages: string[];
  nextStage: string | null;
  isTerminal: boolean;
  isSimulated: true;
  estimatedDeliveryMinutes: number;
  estimatedDeliveryAt: string | null;
  canCancel: boolean;
  cancellationPolicy: string;
  note: string;
}

export interface OrderTrackResponse {
  success: true;
  orderId: string;
  status: string;
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
  } | null;
  items: OrderSnapshotItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  currency: "INR";
  placedAt: string;
  updatedAt: string;
  tracking: OrderTrackingInfo;
}

export interface OrderCancelResponse {
  success: true;
  orderId: string;
  previousStatus: string;
  status: "CANCELLED";
  canCancel: false;
  isTerminal: true;
  updatedAt: string;
  message: string;
}

export interface OrderSimulateNextResponse {
  success: true;
  orderId: string;
  previousStatus: string;
  status: string;
  nextStage: string | null;
  canCancel: boolean;
  isTerminal: boolean;
  isSimulated: true;
  updatedAt: string;
}
