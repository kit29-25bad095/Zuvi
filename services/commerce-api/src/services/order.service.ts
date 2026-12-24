import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  addresses,
  and,
  asc,
  cartItems,
  carts,
  count,
  db,
  desc,
  dishes,
  eq,
  inArray,
  orderItems,
  orderPreviews,
  orders,
  restaurants,
  sql,
} from "@zuvi/database";
import { AppError } from "../utils/errors.js";
import {
  getAllergenMetadataStatus,
  getDishById,
  type AllergenMetadataStatus,
} from "./dish.service.js";
import {
  getActiveCart,
  getUserProfileForSafety,
  validateDishForUserProfile,
  type CartRestaurantInfo,
} from "./cart.service.js";

export const PREVIEW_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const HIGH_VALUE_THRESHOLD_INR = 2000;
const FREE_DELIVERY_THRESHOLD_INR = 500;
const BASE_DELIVERY_FEE_INR = 30;
const PER_KM_FEE_AFTER_3KM_INR = 5;
const MAX_DELIVERY_FEE_INR = 80;
const ESTIMATED_MINUTES_PER_KM = 4; // ~15 km/h urban average (estimate only)
const MIN_TRAVEL_MINUTES = 8;

export interface SnapshotItem {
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
}

export interface AddressSnapshot {
  id: string;
  label: string;
  addressLine: string;
  city: string;
  latitude: number;
  longitude: number;
}

export interface CartSnapshotRecord {
  version: 1;
  snapshotHash: string;
  cartId: string;
  restaurant: CartRestaurantInfo;
  address: AddressSnapshot;
  items: SnapshotItem[];
  lineItemCount: number;
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  total: number;
  currency: "INR";
  pricingRules: {
    freeDeliveryThreshold: number;
    baseDeliveryFee: number;
    distanceKm: number;
  };
  eta: {
    estimatedMinutes: number;
    maxPrepMinutes: number;
    estimatedTravelMinutes: number;
    distanceKm: number;
    isEstimate: true;
    note: string;
  };
  constraints: {
    diet: "veg" | "jain" | "eggetarian" | "nonveg";
    allergens: string[];
    defaultBudget: number | null;
  };
}

export interface AssuranceReportRecord {
  version: 1;
  overallStatus: "PASS" | "UNCERTAIN";
  checks: {
    restaurantAvailability: "PASS";
    diet: "PASS";
    allergens: "PASS" | "UNCERTAIN";
    budget: "PASS";
    address: "PASS";
    eta: "ESTIMATED";
  };
  requiresExtraConfirmation: boolean;
  highValueThreshold: number;
  hasUncertainAllergenMetadata: boolean;
  notes: string[];
  evaluatedAt: string;
}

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
) {
  const estimatedTravelMinutes = Math.max(
    MIN_TRAVEL_MINUTES,
    Math.ceil(distanceKm * ESTIMATED_MINUTES_PER_KM),
  );
  return {
    estimatedMinutes: maxPrepMinutes + estimatedTravelMinutes,
    maxPrepMinutes,
    estimatedTravelMinutes,
    distanceKm,
    isEstimate: true as const,
    note: "Estimated delivery time based on preparation time and straight-line distance; actual delivery time may vary.",
  };
}

function generateConfirmationId(): string {
  return `zvc_${randomBytes(24).toString("base64url")}`;
}

function computeSnapshotHash(payload: {
  cartId: string;
  restaurantId: string;
  addressId: string;
  items: Array<{ dishId: string; quantity: number; unitPrice: number }>;
  subtotal: number;
  deliveryFee: number;
  total: number;
}): string {
  const canonical = {
    ...payload,
    items: [...payload.items].sort((a, b) => a.dishId.localeCompare(b.dishId)),
  };
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

async function resolveDeliveryAddress(
  userId: string,
  addressId?: string,
): Promise<AddressSnapshot> {
  const condition = addressId
    ? and(eq(addresses.id, addressId), eq(addresses.userId, userId))
    : and(eq(addresses.userId, userId), eq(addresses.isDefault, true));

  const [address] = await db
    .select({
      id: addresses.id,
      label: addresses.label,
      addressLine: addresses.addressLine,
      city: addresses.city,
      latitude: addresses.latitude,
      longitude: addresses.longitude,
    })
    .from(addresses)
    .where(condition)
    .limit(1);

  if (!address) {
    throw new AppError(
      "ADDRESS_NOT_FOUND",
      404,
      addressId
        ? "Specified delivery address was not found"
        : "No default delivery address found. Please add or select a delivery address.",
    );
  }

  return address;
}

function isPreviewExpired(expiresAt: Date | string): boolean {
  return new Date(expiresAt).getTime() <= Date.now();
}

function formatPreviewResponse(row: typeof orderPreviews.$inferSelect) {
  const expired = row.status === "pending" && isPreviewExpired(row.expiresAt);
  const effectiveStatus = expired ? "expired" : row.status;
  const canConfirm = effectiveStatus === "pending";

  return {
    id: row.id,
    cartId: row.cartId,
    confirmationId: row.confirmationId,
    status: effectiveStatus,
    canConfirm,
    expiresAt: row.expiresAt,
    confirmedAt: row.confirmedAt,
    createdAt: row.createdAt,
    snapshot: row.cartSnapshot,
    assuranceReport: row.assuranceReport,
  };
}

export async function createOrderPreview(
  userId: string,
  input: { addressId?: string },
) {
  // 1. Load active cart
  const cart = await getActiveCart(userId);
  if (!cart.cartId || cart.status !== "active" || cart.items.length === 0 || !cart.restaurant) {
    throw new AppError(
      "CART_EMPTY",
      400,
      "Your cart is empty. Add items before creating an order preview.",
    );
  }

  // 2. Load delivery address (owned by authenticated user)
  const address = await resolveDeliveryAddress(userId, input.addressId);

  // 3. Load authoritative user profile constraints
  const profile = await getUserProfileForSafety(userId);

  // 4. Re-fetch authoritative dishes & validate restaurant/dish availability & constraints
  const snapshotItems: SnapshotItem[] = [];
  let subtotal = 0;
  let itemCount = 0;
  let maxPrepMinutes = 0;
  let hasUncertainAllergenMetadata = false;
  let restaurantForSnapshot: CartRestaurantInfo | null = null;

  for (const cartItem of cart.items) {
    const dish = await getDishById(cartItem.dishId);
    if (!dish) {
      throw new AppError(
        "DISH_UNAVAILABLE",
        409,
        `Dish '${cartItem.dishId}' is no longer available.`,
      );
    }

    if (!dish.restaurant.isOpen) {
      throw new AppError(
        "RESTAURANT_CLOSED",
        409,
        `Restaurant '${dish.restaurant.name}' (${dish.restaurant.id}) is currently closed and cannot accept orders.`,
      );
    }

    validateDishForUserProfile(dish, profile);

    if (!restaurantForSnapshot) {
      restaurantForSnapshot = {
        id: dish.restaurant.id,
        name: dish.restaurant.name,
        city: dish.restaurant.city,
        cuisine: dish.restaurant.cuisine,
        rating: dish.restaurant.rating,
        openHours: dish.restaurant.openHours,
        isOpen: dish.restaurant.isOpen,
        priceBand: dish.restaurant.priceBand,
        lat: dish.restaurant.lat,
        lng: dish.restaurant.lng,
      };
    }

    const allergenMetadataStatus = getAllergenMetadataStatus(dish.allergens);
    const lineTotal = dish.price * cartItem.quantity;

    subtotal += lineTotal;
    itemCount += cartItem.quantity;
    if (dish.prepMinutes > maxPrepMinutes) {
      maxPrepMinutes = dish.prepMinutes;
    }
    if (allergenMetadataStatus === "MISSING") {
      hasUncertainAllergenMetadata = true;
    }

    snapshotItems.push({
      dishId: dish.id,
      dishName: dish.name,
      vegType: dish.vegType,
      jainFriendly: dish.jainFriendly,
      allergens: dish.allergens,
      allergenMetadataStatus,
      prepMinutes: dish.prepMinutes,
      unitPrice: dish.price,
      quantity: cartItem.quantity,
      lineTotal,
    });
  }

  if (!restaurantForSnapshot) {
    throw new AppError("CART_EMPTY", 400, "No valid items found in cart.");
  }

  // 5. Compute deterministic delivery fee, total, and estimated ETA
  const distanceKm = calculateDistanceKm(
    restaurantForSnapshot.lat,
    restaurantForSnapshot.lng,
    address.latitude,
    address.longitude,
  );
  const deliveryFee = calculateDeliveryFee(subtotal, distanceKm);
  const total = subtotal + deliveryFee;
  const eta = estimateDeliveryEta(maxPrepMinutes, distanceKm);

  // 6. Enforce user budget constraint deterministically
  if (profile.defaultBudget !== null && total > profile.defaultBudget) {
    throw new AppError(
      "BUDGET_EXCEEDED",
      422,
      `Order total (₹${total}) exceeds your saved budget of ₹${profile.defaultBudget}. Update your cart or budget before ordering.`,
    );
  }

  const snapshotHash = computeSnapshotHash({
    cartId: cart.cartId,
    restaurantId: restaurantForSnapshot.id,
    addressId: address.id,
    items: snapshotItems.map((i) => ({
      dishId: i.dishId,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
    })),
    subtotal,
    deliveryFee,
    total,
  });

  const cartSnapshot: CartSnapshotRecord = {
    version: 1,
    snapshotHash,
    cartId: cart.cartId,
    restaurant: restaurantForSnapshot,
    address,
    items: snapshotItems,
    lineItemCount: snapshotItems.length,
    itemCount,
    subtotal,
    deliveryFee,
    total,
    currency: "INR",
    pricingRules: {
      freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD_INR,
      baseDeliveryFee: BASE_DELIVERY_FEE_INR,
      distanceKm,
    },
    eta,
    constraints: {
      diet: profile.diet,
      allergens: profile.allergens,
      defaultBudget: profile.defaultBudget,
    },
  };

  const notes: string[] = [];
  if (hasUncertainAllergenMetadata) {
    notes.push(
      "One or more items have missing allergen metadata (empty allergen array does NOT prove allergen-free status).",
    );
  }
  const requiresExtraConfirmation = total > HIGH_VALUE_THRESHOLD_INR;
  if (requiresExtraConfirmation) {
    notes.push(
      `Order total (₹${total}) exceeds ₹${HIGH_VALUE_THRESHOLD_INR}; additional confirmation is recommended.`,
    );
  }

  const assuranceReport: AssuranceReportRecord = {
    version: 1,
    overallStatus: hasUncertainAllergenMetadata ? "UNCERTAIN" : "PASS",
    checks: {
      restaurantAvailability: "PASS",
      diet: "PASS",
      allergens: hasUncertainAllergenMetadata ? "UNCERTAIN" : "PASS",
      budget: "PASS",
      address: "PASS",
      eta: "ESTIMATED",
    },
    requiresExtraConfirmation,
    highValueThreshold: HIGH_VALUE_THRESHOLD_INR,
    hasUncertainAllergenMetadata,
    notes,
    evaluatedAt: new Date().toISOString(),
  };

  const confirmationId = generateConfirmationId();
  const expiresAt = new Date(Date.now() + PREVIEW_TTL_MS);

  // Invalidate any prior pending previews for this cart and insert the new immutable preview atomically.
  const [, insertedRows] = await db.batch([
    db
      .update(orderPreviews)
      .set({ status: "invalidated" })
      .where(
        and(
          eq(orderPreviews.userId, userId),
          eq(orderPreviews.cartId, cart.cartId),
          eq(orderPreviews.status, "pending"),
        ),
      ),
    db
      .insert(orderPreviews)
      .values({
        userId,
        cartId: cart.cartId,
        confirmationId,
        cartSnapshot: cartSnapshot as unknown as Record<string, unknown>,
        assuranceReport: assuranceReport as unknown as Record<string, unknown>,
        status: "pending",
        expiresAt,
      })
      .returning(),
  ]);

  return formatPreviewResponse(insertedRows[0]);
}

export async function getOrderPreviewById(userId: string, previewId: string) {
  const [preview] = await db
    .select()
    .from(orderPreviews)
    .where(and(eq(orderPreviews.id, previewId), eq(orderPreviews.userId, userId)))
    .limit(1);

  if (!preview) {
    throw new AppError("ORDER_PREVIEW_NOT_FOUND", 404, "Order preview not found");
  }

  return formatPreviewResponse(preview);
}

async function markPreviewStatusIfPending(
  previewId: string,
  userId: string,
  status: "invalidated" | "expired",
) {
  await db
    .update(orderPreviews)
    .set({ status })
    .where(
      and(
        eq(orderPreviews.id, previewId),
        eq(orderPreviews.userId, userId),
        eq(orderPreviews.status, "pending"),
      ),
    );
}

function throwForNonPendingStatus(status: string): never {
  switch (status) {
    case "consumed":
    case "confirmed":
      throw new AppError(
        "PREVIEW_ALREADY_CONSUMED",
        409,
        "This order confirmation has already been used.",
      );
    case "invalidated":
      throw new AppError(
        "PREVIEW_INVALIDATED",
        409,
        "This order preview is no longer valid. Please create a new preview.",
      );
    case "expired":
      throw new AppError(
        "PREVIEW_EXPIRED",
        409,
        "This order preview has expired. Please create a new preview.",
      );
    default:
      throw new AppError(
        "PREVIEW_INVALIDATED",
        409,
        "This order preview cannot be confirmed.",
      );
  }
}

export async function confirmOrder(userId: string, confirmationId: string) {
  const trimmedConfirmationId = confirmationId.trim();

  // 1. Lookup preview bound to confirmationId and authenticated user
  const [preview] = await db
    .select()
    .from(orderPreviews)
    .where(eq(orderPreviews.confirmationId, trimmedConfirmationId))
    .limit(1);

  if (!preview) {
    throw new AppError(
      "INVALID_CONFIRMATION_ID",
      404,
      "Invalid or unknown confirmation ID.",
    );
  }

  // Strictly prevent cross-user confirmation without leaking preview existence details
  if (preview.userId !== userId) {
    throw new AppError(
      "ORDER_PREVIEW_NOT_FOUND",
      404,
      "Order preview not found.",
    );
  }

  // 2. Check lifecycle status & expiry
  if (preview.status !== "pending") {
    throwForNonPendingStatus(preview.status);
  }

  if (isPreviewExpired(preview.expiresAt)) {
    await markPreviewStatusIfPending(preview.id, userId, "expired");
    throw new AppError(
      "PREVIEW_EXPIRED",
      409,
      "This order preview has expired. Please create a new preview.",
    );
  }

  const snapshot = preview.cartSnapshot as unknown as CartSnapshotRecord;
  if (!snapshot || !Array.isArray(snapshot.items) || snapshot.items.length === 0) {
    await markPreviewStatusIfPending(preview.id, userId, "invalidated");
    throw new AppError(
      "PREVIEW_INVALIDATED",
      409,
      "Order preview snapshot is invalid. Please create a new preview.",
    );
  }

  // 3. Revalidate active cart hasn't changed or been checked out
  const [activeCart] = await db
    .select({ id: carts.id, status: carts.status })
    .from(carts)
    .where(and(eq(carts.id, preview.cartId), eq(carts.userId, userId)))
    .limit(1);

  if (!activeCart || activeCart.status !== "active") {
    await markPreviewStatusIfPending(preview.id, userId, "invalidated");
    throw new AppError(
      "CART_CHANGED",
      409,
      "Your cart is no longer active. Please create a new order preview.",
    );
  }

  const currentItems = await db
    .select({
      dishId: cartItems.dishId,
      quantity: cartItems.quantity,
    })
    .from(cartItems)
    .where(eq(cartItems.cartId, activeCart.id))
    .orderBy(asc(cartItems.dishId));

  const snapshotItemsSorted = [...snapshot.items].sort((a, b) =>
    a.dishId.localeCompare(b.dishId),
  );

  if (currentItems.length !== snapshotItemsSorted.length) {
    await markPreviewStatusIfPending(preview.id, userId, "invalidated");
    throw new AppError(
      "CART_CHANGED",
      409,
      "Your cart contents have changed since this preview was created. Please preview again.",
    );
  }

  for (let i = 0; i < currentItems.length; i++) {
    if (
      currentItems[i].dishId !== snapshotItemsSorted[i].dishId ||
      currentItems[i].quantity !== snapshotItemsSorted[i].quantity
    ) {
      await markPreviewStatusIfPending(preview.id, userId, "invalidated");
      throw new AppError(
        "CART_CHANGED",
        409,
        "Your cart items or quantities have changed since this preview was created. Please preview again.",
      );
    }
  }

  // 4. Re-verify delivery address ownership & existence
  await resolveDeliveryAddress(userId, snapshot.address.id);

  // 5. Re-fetch authoritative profile & dishes, revalidate availability, prices & safety rules
  const profile = await getUserProfileForSafety(userId);
  let recomputedSubtotal = 0;

  for (const snapItem of snapshotItemsSorted) {
    const dish = await getDishById(snapItem.dishId);
    if (!dish) {
      await markPreviewStatusIfPending(preview.id, userId, "invalidated");
      throw new AppError(
        "DISH_UNAVAILABLE",
        409,
        `Dish '${snapItem.dishId}' is no longer available.`,
      );
    }

    if (!dish.restaurant.isOpen) {
      await markPreviewStatusIfPending(preview.id, userId, "invalidated");
      throw new AppError(
        "RESTAURANT_CLOSED",
        409,
        `Restaurant '${dish.restaurant.name}' (${dish.restaurant.id}) is now closed and cannot accept orders.`,
      );
    }

    if (dish.price !== snapItem.unitPrice) {
      await markPreviewStatusIfPending(preview.id, userId, "invalidated");
      throw new AppError(
        "PRICE_CHANGED",
        409,
        `Price for '${dish.name}' (${dish.id}) changed from ₹${snapItem.unitPrice} to ₹${dish.price}. Please preview again.`,
      );
    }

    try {
      validateDishForUserProfile(dish, profile);
    } catch (error) {
      await markPreviewStatusIfPending(preview.id, userId, "invalidated");
      throw error;
    }

    recomputedSubtotal += dish.price * snapItem.quantity;
  }

  if (recomputedSubtotal !== snapshot.subtotal) {
    await markPreviewStatusIfPending(preview.id, userId, "invalidated");
    throw new AppError(
      "PRICE_CHANGED",
      409,
      "Order subtotal no longer matches the preview snapshot. Please preview again.",
    );
  }

  const expectedTotal = recomputedSubtotal + snapshot.deliveryFee;
  if (expectedTotal !== snapshot.total) {
    await markPreviewStatusIfPending(preview.id, userId, "invalidated");
    throw new AppError(
      "PRICE_CHANGED",
      409,
      "Order total no longer matches the preview snapshot. Please preview again.",
    );
  }

  if (profile.defaultBudget !== null && expectedTotal > profile.defaultBudget) {
    await markPreviewStatusIfPending(preview.id, userId, "invalidated");
    throw new AppError(
      "BUDGET_EXCEEDED",
      422,
      `Order total (₹${expectedTotal}) exceeds your current budget of ₹${profile.defaultBudget}.`,
    );
  }

  // Verify snapshot hash integrity
  const currentHash = computeSnapshotHash({
    cartId: activeCart.id,
    restaurantId: snapshot.restaurant.id,
    addressId: snapshot.address.id,
    items: snapshotItemsSorted.map((i) => ({
      dishId: i.dishId,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
    })),
    subtotal: recomputedSubtotal,
    deliveryFee: snapshot.deliveryFee,
    total: expectedTotal,
  });

  if (currentHash !== snapshot.snapshotHash) {
    await markPreviewStatusIfPending(preview.id, userId, "invalidated");
    throw new AppError(
      "CART_CHANGED",
      409,
      "Order preview integrity check failed. Please preview again.",
    );
  }

  // 6. ATOMIC SINGLE-USE CONFIRMATION CLAIM
  // PostgreSQL executes this single UPDATE under a row-level lock.
  // Under concurrent duplicate requests, EXACTLY ONE request receives a row back.
  const now = new Date();
  const claimed = await db
    .update(orderPreviews)
    .set({
      status: "consumed",
      confirmedAt: now,
    })
    .where(
      and(
        eq(orderPreviews.id, preview.id),
        eq(orderPreviews.userId, userId),
        eq(orderPreviews.confirmationId, trimmedConfirmationId),
        eq(orderPreviews.status, "pending"),
        sql`${orderPreviews.expiresAt} > NOW()`,
      ),
    )
    .returning({ id: orderPreviews.id });

  if (claimed.length === 0) {
    const [latest] = await db
      .select({ status: orderPreviews.status, expiresAt: orderPreviews.expiresAt })
      .from(orderPreviews)
      .where(eq(orderPreviews.id, preview.id))
      .limit(1);

    if (!latest) {
      throw new AppError("ORDER_PREVIEW_NOT_FOUND", 404, "Order preview not found.");
    }
    if (latest.status === "pending" && isPreviewExpired(latest.expiresAt)) {
      throw new AppError(
        "PREVIEW_EXPIRED",
        409,
        "This order preview has expired. Please create a new preview.",
      );
    }
    throwForNonPendingStatus(latest.status);
  }

  // 7. Create order, order_items, and transition cart to checked_out atomically via Neon HTTP batch transaction.
  const orderId = randomUUID();
  const orderItemValues = snapshotItemsSorted.map((item) => ({
    orderId,
    dishId: item.dishId,
    dishNameSnapshot: item.dishName,
    unitPrice: item.unitPrice,
    quantity: item.quantity,
    lineTotal: item.unitPrice * item.quantity,
  }));

  try {
    await db.batch([
      db.insert(orders).values({
        id: orderId,
        userId,
        addressId: snapshot.address.id,
        status: "PLACED",
        subtotal: recomputedSubtotal,
        deliveryFee: snapshot.deliveryFee,
        total: expectedTotal,
        createdAt: now,
        updatedAt: now,
      }),
      db.insert(orderItems).values(orderItemValues),
      db
        .update(carts)
        .set({ status: "checked_out", updatedAt: now })
        .where(
          and(
            eq(carts.id, activeCart.id),
            eq(carts.userId, userId),
            eq(carts.status, "active"),
          ),
        ),
    ]);
  } catch (error) {
    // Compensate preview status so a failed write does not leave an orphaned consumed preview.
    await db
      .update(orderPreviews)
      .set({ status: "invalidated" })
      .where(eq(orderPreviews.id, preview.id))
      .catch(() => {
        // Best effort compensation.
      });
    throw error;
  }

  const createdOrder = await getOrderByIdForUser(userId, orderId);

  return {
    order: createdOrder,
    previewId: preview.id,
    confirmationId: trimmedConfirmationId,
    simulationNote:
      "Order placed using simulated acceptance (no live payment gateway charge was made).",
  };
}

export async function getOrderByIdForUser(userId: string, orderId: string) {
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

  const items = await db
    .select({
      id: orderItems.id,
      dishId: orderItems.dishId,
      dishNameSnapshot: orderItems.dishNameSnapshot,
      unitPrice: orderItems.unitPrice,
      quantity: orderItems.quantity,
      lineTotal: orderItems.lineTotal,
      createdAt: orderItems.createdAt,
      restaurantId: restaurants.id,
      restaurantName: restaurants.name,
      restaurantCity: restaurants.city,
      restaurantCuisine: restaurants.cuisine,
      restaurantRating: restaurants.rating,
    })
    .from(orderItems)
    .innerJoin(dishes, eq(orderItems.dishId, dishes.id))
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(orderItems.orderId, order.id))
    .orderBy(asc(orderItems.createdAt), asc(orderItems.id));

  const restaurant =
    items.length > 0
      ? {
          id: items[0].restaurantId,
          name: items[0].restaurantName,
          city: items[0].restaurantCity,
          cuisine: items[0].restaurantCuisine,
          rating: items[0].restaurantRating,
        }
      : null;

  return {
    id: order.id,
    status: order.status,
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    total: order.total,
    currency: "INR" as const,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    restaurant,
    address: {
      id: order.addressId,
      label: order.addressLabel,
      addressLine: order.addressLine,
      city: order.addressCity,
      latitude: order.addressLatitude,
      longitude: order.addressLongitude,
    },
    items: items.map((item) => ({
      id: item.id,
      dishId: item.dishId,
      dishNameSnapshot: item.dishNameSnapshot,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      lineTotal: item.lineTotal,
    })),
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

export async function listOrdersForUser(
  userId: string,
  pagination: {
    page: number;
    limit: number;
    status?:
      | "PLACED"
      | "ACCEPTED"
      | "PREPARING"
      | "OUT_FOR_DELIVERY"
      | "DELIVERED"
      | "CANCELLED";
  },
) {
  const { page, limit, status } = pagination;
  const offset = (page - 1) * limit;

  const whereClause = status
    ? and(eq(orders.userId, userId), eq(orders.status, status))
    : eq(orders.userId, userId);

  const [{ total }] = await db
    .select({ total: count() })
    .from(orders)
    .where(whereClause);

  const rows = await db
    .select({
      id: orders.id,
      status: orders.status,
      subtotal: orders.subtotal,
      deliveryFee: orders.deliveryFee,
      total: orders.total,
      createdAt: orders.createdAt,
      updatedAt: orders.updatedAt,
    })
    .from(orders)
    .where(whereClause)
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(limit)
    .offset(offset);

  const orderIds = rows.map((r) => r.id);
  const itemRows =
    orderIds.length > 0
      ? await db
          .select({
            orderId: orderItems.orderId,
            quantity: orderItems.quantity,
            restaurantId: restaurants.id,
            restaurantName: restaurants.name,
            restaurantCity: restaurants.city,
          })
          .from(orderItems)
          .innerJoin(dishes, eq(orderItems.dishId, dishes.id))
          .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
          .where(inArray(orderItems.orderId, orderIds))
      : [];

  const statsByOrder = new Map<
    string,
    {
      itemCount: number;
      restaurant: { id: string; name: string; city: string } | null;
    }
  >();

  for (const item of itemRows) {
    const existing = statsByOrder.get(item.orderId) ?? {
      itemCount: 0,
      restaurant: {
        id: item.restaurantId,
        name: item.restaurantName,
        city: item.restaurantCity,
      },
    };
    existing.itemCount += item.quantity;
    statsByOrder.set(item.orderId, existing);
  }

  const totalPages = total > 0 ? Math.ceil(total / limit) : 0;

  return {
    orders: rows.map((row) => {
      const stats = statsByOrder.get(row.id);
      return {
        id: row.id,
        status: row.status,
        subtotal: row.subtotal,
        deliveryFee: row.deliveryFee,
        total: row.total,
        currency: "INR" as const,
        itemCount: stats?.itemCount ?? 0,
        restaurant: stats?.restaurant ?? null,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      };
    }),
    count: rows.length,
    total,
    page,
    limit,
    totalPages,
    hasMore: page < totalPages,
  };
}
