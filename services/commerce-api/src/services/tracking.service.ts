import {
  addresses,
  and,
  asc,
  db,
  dishes,
  eq,
  inArray,
  orderItems,
  orders,
  restaurants,
} from "@zuvi/database";
import { AppError } from "../utils/errors.js";
import {
  calculateDistanceKm,
  estimateDeliveryEta,
} from "./order.service.js";

export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export const LIFECYCLE_STAGES: readonly OrderStatus[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
] as const;

export const NEXT_ORDER_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  PLACED: "ACCEPTED",
  ACCEPTED: "PREPARING",
  PREPARING: "OUT_FOR_DELIVERY",
  OUT_FOR_DELIVERY: "DELIVERED",
};

export const CANCELLABLE_ORDER_STATUSES: readonly OrderStatus[] = [
  "PLACED",
  "ACCEPTED",
] as const;

export const CANCELLATION_POLICY =
  "Orders may be cancelled only while status is PLACED or ACCEPTED. Once the restaurant starts PREPARING the order, cancellation is no longer permitted.";

export function canCancelOrder(status: OrderStatus): boolean {
  return (CANCELLABLE_ORDER_STATUSES as readonly string[]).includes(status);
}

export function getNextOrderStatus(status: OrderStatus): OrderStatus | null {
  return NEXT_ORDER_STATUS[status] ?? null;
}

export function isTerminalOrderStatus(status: OrderStatus): boolean {
  return status === "DELIVERED" || status === "CANCELLED";
}

async function getOwnedOrderRow(userId: string, orderId: string) {
  const [order] = await db
    .select({
      id: orders.id,
      userId: orders.userId,
      addressId: orders.addressId,
      status: orders.status,
      subtotal: orders.subtotal,
      deliveryFee: orders.deliveryFee,
      total: orders.total,
      createdAt: orders.createdAt,
      updatedAt: orders.updatedAt,
      addressLabel: addresses.label,
      addressLine: addresses.addressLine,
      addressCity: addresses.city,
      addressLatitude: addresses.latitude,
      addressLongitude: addresses.longitude,
    })
    .from(orders)
    .innerJoin(addresses, eq(orders.addressId, addresses.id))
    .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
    .limit(1);

  if (!order) {
    throw new AppError("ORDER_NOT_FOUND", 404, "Order not found");
  }

  return order;
}

function estimateRemainingMinutes(
  status: OrderStatus,
  baseEtaMinutes: number,
): number {
  switch (status) {
    case "PLACED":
      return baseEtaMinutes;
    case "ACCEPTED":
      return Math.max(5, Math.round(baseEtaMinutes * 0.85));
    case "PREPARING":
      return Math.max(5, Math.round(baseEtaMinutes * 0.6));
    case "OUT_FOR_DELIVERY":
      return Math.max(3, Math.round(baseEtaMinutes * 0.3));
    case "DELIVERED":
    case "CANCELLED":
      return 0;
  }
}

export async function getOrderStatus(userId: string, orderId: string) {
  const [order] = await db
    .select({
      id: orders.id,
      status: orders.status,
      updatedAt: orders.updatedAt,
    })
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
    .limit(1);

  if (!order) {
    throw new AppError("ORDER_NOT_FOUND", 404, "Order not found");
  }

  const status = order.status as OrderStatus;
  return {
    orderId: order.id,
    status,
    nextStage: getNextOrderStatus(status),
    canCancel: canCancelOrder(status),
    isTerminal: isTerminalOrderStatus(status),
    isSimulated: true as const,
    updatedAt: order.updatedAt,
  };
}

export async function trackOrder(userId: string, orderId: string) {
  const order = await getOwnedOrderRow(userId, orderId);

  const items = await db
    .select({
      id: orderItems.id,
      dishId: orderItems.dishId,
      dishNameSnapshot: orderItems.dishNameSnapshot,
      unitPrice: orderItems.unitPrice,
      quantity: orderItems.quantity,
      lineTotal: orderItems.lineTotal,
      prepMinutes: dishes.prepMinutes,
      restaurantId: restaurants.id,
      restaurantName: restaurants.name,
      restaurantCity: restaurants.city,
      restaurantCuisine: restaurants.cuisine,
      restaurantLat: restaurants.lat,
      restaurantLng: restaurants.lng,
    })
    .from(orderItems)
    .innerJoin(dishes, eq(orderItems.dishId, dishes.id))
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(orderItems.orderId, order.id))
    .orderBy(asc(orderItems.createdAt), asc(orderItems.id));

  let maxPrepMinutes = 0;
  for (const item of items) {
    if (item.prepMinutes > maxPrepMinutes) {
      maxPrepMinutes = item.prepMinutes;
    }
  }

  const restaurant =
    items.length > 0
      ? {
          id: items[0].restaurantId,
          name: items[0].restaurantName,
          city: items[0].restaurantCity,
          cuisine: items[0].restaurantCuisine,
        }
      : null;

  const distanceKm =
    items.length > 0
      ? calculateDistanceKm(
          items[0].restaurantLat,
          items[0].restaurantLng,
          order.addressLatitude,
          order.addressLongitude,
        )
      : 0;

  const eta = estimateDeliveryEta(maxPrepMinutes, distanceKm);
  const status = order.status as OrderStatus;
  const estimatedDeliveryMinutes = estimateRemainingMinutes(
    status,
    eta.estimatedMinutes,
  );
  const estimatedDeliveryAt =
    isTerminalOrderStatus(status)
      ? null
      : new Date(
          new Date(order.createdAt).getTime() + eta.estimatedMinutes * 60_000,
        ).toISOString();

  const stageIndex = LIFECYCLE_STAGES.indexOf(status);

  return {
    orderId: order.id,
    status,
    restaurant,
    items: items.map((item) => ({
      id: item.id,
      dishId: item.dishId,
      dishNameSnapshot: item.dishNameSnapshot,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      lineTotal: item.lineTotal,
    })),
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    total: order.total,
    currency: "INR" as const,
    placedAt: order.createdAt,
    updatedAt: order.updatedAt,
    tracking: {
      currentStage: status,
      stageIndex,
      totalStages: LIFECYCLE_STAGES.length,
      stages: [...LIFECYCLE_STAGES],
      nextStage: getNextOrderStatus(status),
      isTerminal: isTerminalOrderStatus(status),
      isSimulated: true as const,
      estimatedDeliveryMinutes,
      estimatedDeliveryAt,
      canCancel: canCancelOrder(status),
      cancellationPolicy: CANCELLATION_POLICY,
      note: "Simulated order lifecycle tracking for prototype demonstration (no live restaurant dispatch or driver GPS).",
    },
  };
}

function throwForTerminalOrConflict(
  latestStatus: OrderStatus,
  action: "advance" | "cancel",
): never {
  if (latestStatus === "CANCELLED") {
    throw new AppError(
      "ORDER_ALREADY_CANCELLED",
      409,
      "This order has already been cancelled.",
    );
  }
  if (latestStatus === "DELIVERED") {
    throw new AppError(
      "ORDER_ALREADY_DELIVERED",
      409,
      "This order has already been delivered.",
    );
  }
  if (action === "cancel") {
    throw new AppError(
      "ORDER_NOT_CANCELLABLE",
      409,
      `Order cannot be cancelled while status is '${latestStatus}'. ${CANCELLATION_POLICY}`,
    );
  }
  throw new AppError(
    "INVALID_STATUS_TRANSITION",
    409,
    `Order status changed concurrently to '${latestStatus}'. Retry to view the latest status.`,
  );
}

/**
 * Controlled lifecycle simulation endpoint helper.
 * Advances an order by EXACTLY one valid stage using an atomic conditional UPDATE.
 */
export async function simulateAdvanceOrderStatus(
  userId: string,
  orderId: string,
) {
  const [current] = await db
    .select({
      id: orders.id,
      status: orders.status,
    })
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
    .limit(1);

  if (!current) {
    throw new AppError("ORDER_NOT_FOUND", 404, "Order not found");
  }

  const currentStatus = current.status as OrderStatus;
  const nextStatus = getNextOrderStatus(currentStatus);

  if (!nextStatus) {
    throwForTerminalOrConflict(currentStatus, "advance");
  }

  // Atomic conditional update guarded by expected current status.
  // Concurrent requests cannot skip stages or overwrite CANCELLED/DELIVERED.
  const now = new Date();
  const updated = await db
    .update(orders)
    .set({ status: nextStatus, updatedAt: now })
    .where(
      and(
        eq(orders.id, orderId),
        eq(orders.userId, userId),
        eq(orders.status, currentStatus),
      ),
    )
    .returning({
      id: orders.id,
      status: orders.status,
      updatedAt: orders.updatedAt,
    });

  if (updated.length === 0) {
    const [latest] = await db
      .select({ status: orders.status })
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
      .limit(1);

    if (!latest) {
      throw new AppError("ORDER_NOT_FOUND", 404, "Order not found");
    }
    throwForTerminalOrConflict(latest.status as OrderStatus, "advance");
  }

  const newStatus = updated[0].status as OrderStatus;
  return {
    orderId: updated[0].id,
    previousStatus: currentStatus,
    status: newStatus,
    nextStage: getNextOrderStatus(newStatus),
    canCancel: canCancelOrder(newStatus),
    isTerminal: isTerminalOrderStatus(newStatus),
    isSimulated: true as const,
    updatedAt: updated[0].updatedAt,
  };
}

/**
 * Cancels an order strictly within allowed policy states (PLACED, ACCEPTED)
 * using an atomic conditional UPDATE.
 */
export async function cancelOrder(userId: string, orderId: string) {
  const [current] = await db
    .select({
      id: orders.id,
      status: orders.status,
    })
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
    .limit(1);

  if (!current) {
    throw new AppError("ORDER_NOT_FOUND", 404, "Order not found");
  }

  const currentStatus = current.status as OrderStatus;
  if (!canCancelOrder(currentStatus)) {
    throwForTerminalOrConflict(currentStatus, "cancel");
  }

  // Atomic conditional update guarded by cancellable statuses.
  const now = new Date();
  const updated = await db
    .update(orders)
    .set({ status: "CANCELLED", updatedAt: now })
    .where(
      and(
        eq(orders.id, orderId),
        eq(orders.userId, userId),
        inArray(orders.status, [...CANCELLABLE_ORDER_STATUSES]),
      ),
    )
    .returning({
      id: orders.id,
      status: orders.status,
      updatedAt: orders.updatedAt,
    });

  if (updated.length === 0) {
    const [latest] = await db
      .select({ status: orders.status })
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
      .limit(1);

    if (!latest) {
      throw new AppError("ORDER_NOT_FOUND", 404, "Order not found");
    }
    throwForTerminalOrConflict(latest.status as OrderStatus, "cancel");
  }

  return {
    orderId: updated[0].id,
    previousStatus: currentStatus,
    status: "CANCELLED" as const,
    canCancel: false,
    isTerminal: true,
    updatedAt: updated[0].updatedAt,
    message: "Order has been cancelled successfully.",
  };
}
