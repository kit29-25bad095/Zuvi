import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  addresses,
  and,
  asc,
  assurancePassports,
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
import {
  HIGH_VALUE_THRESHOLD_INR,
  calculateDeliveryFee,
  calculateDistanceKm,
  createConstraintLedger,
  estimateDeliveryEta,
  evaluateOrderAssurance,
  generateOrderAssurancePassport,
  getAllergenMetadataStatus,
  mergeConstraintLedger,
  type AllergenMetadataStatus,
  type AssuranceReport,
  type ConstraintMergeInput,
  type OrderAssurancePassport,
} from "@zuvi/order-assurance";
import { AppError } from "../utils/errors.js";
import { getDishById } from "./dish.service.js";
import {
  getActiveCart,
  getUserProfileForSafety,
  type CartRestaurantInfo,
} from "./cart.service.js";

// Re-export authoritative shared helpers from @zuvi/order-assurance
export {
  HIGH_VALUE_THRESHOLD_INR,
  calculateDeliveryFee,
  calculateDistanceKm,
  estimateDeliveryEta,
};

export const PREVIEW_TTL_MS = 5 * 60 * 1000; // 5 minutes
const FREE_DELIVERY_THRESHOLD_INR = 500;
const BASE_DELIVERY_FEE_INR = 30;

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
  version: 2;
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
    jainRequired: boolean;
    maxDeliveryMinutes: number | null;
    preferredCuisines: string[];
    cuisinePriority: "hard" | "soft";
    spicePreference: {
      min?: number;
      max?: number;
      priority: "hard" | "soft";
    } | null;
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

function mapAssuranceFailureToError(report: AssuranceReport): AppError {
  const allFindings = [
    ...report.cartFindings,
    ...report.dishFindings,
  ];
  const primaryBlock = allFindings.find((f) => f.severity === "BLOCK");
  if (primaryBlock) {
    const statusCode =
      primaryBlock.code === "RESTAURANT_CLOSED" ||
      primaryBlock.code === "DISH_UNAVAILABLE" ||
      primaryBlock.code === "RESTAURANT_MISMATCH"
        ? 409
        : 422;
    return new AppError(primaryBlock.code, statusCode, primaryBlock.message);
  }

  const primaryUncertain = allFindings.find((f) => f.severity === "UNCERTAIN");
  if (primaryUncertain) {
    return new AppError(
      primaryUncertain.code,
      422,
      primaryUncertain.message,
    );
  }

  return new AppError(
    "ASSURANCE_FAILED",
    422,
    "Order did not pass assurance verification.",
  );
}

function formatPreviewResponse(row: typeof orderPreviews.$inferSelect) {
  const expired = row.status === "pending" && isPreviewExpired(row.expiresAt);
  const effectiveStatus = expired ? "expired" : row.status;
  const assurance = row.assuranceReport as {
    overallStatus?: string;
    passportId?: string;
    requiresExtraConfirmation?: boolean;
  };
  const canConfirm =
    effectiveStatus === "pending" && assurance.overallStatus === "PASS";

  return {
    id: row.id,
    cartId: row.cartId,
    confirmationId: row.confirmationId,
    passportId: assurance.passportId ?? null,
    status: effectiveStatus,
    canConfirm,
    requiresExtraConfirmation: Boolean(assurance.requiresExtraConfirmation),
    expiresAt: row.expiresAt,
    confirmedAt: row.confirmedAt,
    createdAt: row.createdAt,
    snapshot: row.cartSnapshot,
    assuranceReport: row.assuranceReport,
  };
}

export async function createOrderPreview(
  userId: string,
  input: { addressId?: string; constraints?: ConstraintMergeInput },
) {
  // 1. Load active cart
  const cart = await getActiveCart(userId);
  if (
    !cart.cartId ||
    cart.status !== "active" ||
    cart.items.length === 0 ||
    !cart.restaurant
  ) {
    throw new AppError(
      "CART_EMPTY",
      400,
      "Your cart is empty. Add items before creating an order preview.",
    );
  }

  // 2. Load delivery address (owned by authenticated user)
  const address = await resolveDeliveryAddress(userId, input.addressId);

  // 3. Load authoritative user profile & build Constraint Ledger
  const profile = await getUserProfileForSafety(userId);
  let ledger = createConstraintLedger({
    userId,
    diet: profile.diet,
    declaredAllergens: profile.allergens,
    jainRequired: profile.diet === "jain",
    maxBudget: profile.defaultBudget,
    source: "profile",
  });
  if (input.constraints) {
    ledger = mergeConstraintLedger(ledger, {
      ...input.constraints,
      source: input.constraints.source ?? "conversation",
    });
  }

  // 4. Re-fetch authoritative dishes & restaurant (incl. untrusted description strictly for catalogue validator)
  const dishRows = await Promise.all(
    cart.items.map(async (ci) => ({
      quantity: ci.quantity,
      dishId: ci.dishId,
      dish: await getDishById(ci.dishId),
    })),
  );

  const [restRow] = await db
    .select({
      id: restaurants.id,
      name: restaurants.name,
      city: restaurants.city,
      cuisine: restaurants.cuisine,
      description: restaurants.description,
      rating: restaurants.rating,
      openHours: restaurants.openHours,
      isOpen: restaurants.isOpen,
      priceBand: restaurants.priceBand,
      lat: restaurants.lat,
      lng: restaurants.lng,
    })
    .from(restaurants)
    .where(eq(restaurants.id, cart.restaurant.id))
    .limit(1);

  const missingDish = dishRows.find((r) => !r.dish);
  if (missingDish) {
    throw new AppError(
      "DISH_UNAVAILABLE",
      409,
      `Dish '${missingDish.dishId}' is no longer available.`,
    );
  }

  const evalInput = {
    userId,
    cartId: cart.cartId,
    restaurant: restRow ?? null,
    selectedRestaurantId: cart.restaurant.id,
    items: dishRows.map((r) => ({
      dishId: r.dishId,
      quantity: r.quantity,
      dish: r.dish
        ? {
            id: r.dish.id,
            restaurantId: r.dish.restaurantId,
            name: r.dish.name,
            vegType: r.dish.vegType,
            jainFriendly: r.dish.jainFriendly,
            spiceLevel: r.dish.spiceLevel,
            allergens: r.dish.allergens,
            price: r.dish.price,
            prepMinutes: r.dish.prepMinutes,
            rating: r.dish.rating,
            exists: true,
            isAvailable: true,
          }
        : null,
    })),
    address,
    ledger,
  };

  // 5. Execute all 6 independent OAE validators & generate Order Assurance Passport
  const previewId = randomUUID();
  const report = evaluateOrderAssurance(evalInput);
  const passport: OrderAssurancePassport = generateOrderAssurancePassport(
    { ...evalInput, orderPreviewId: report.overallStatus === "PASS" ? previewId : null },
    report,
  );

  // Persist passport for auditability even if BLOCK / UNCERTAIN.
  if (report.overallStatus !== "PASS") {
    await db.insert(assurancePassports).values({
      id: passport.passportId,
      userId,
      cartId: cart.cartId,
      orderPreviewId: null,
      overallStatus: passport.overallStatus,
      validityStatus: "active",
      engineVersion: passport.engineVersion,
      snapshotHash: passport.snapshotHash,
      passport: passport as unknown as Record<string, unknown>,
    });

    throw mapAssuranceFailureToError(report);
  }

  // 6. Build immutable preview snapshot from authoritative DB values
  const snapshotItems: SnapshotItem[] = dishRows.map((r) => {
    const d = r.dish!;
    return {
      dishId: d.id,
      dishName: d.name,
      vegType: d.vegType,
      jainFriendly: d.jainFriendly,
      allergens: d.allergens,
      allergenMetadataStatus: getAllergenMetadataStatus(d.allergens),
      prepMinutes: d.prepMinutes,
      unitPrice: d.price,
      quantity: r.quantity,
      lineTotal: d.price * r.quantity,
    };
  });

  const restaurantForSnapshot: CartRestaurantInfo = {
    id: restRow!.id,
    name: restRow!.name,
    city: restRow!.city,
    cuisine: restRow!.cuisine,
    rating: restRow!.rating,
    openHours: restRow!.openHours,
    isOpen: restRow!.isOpen,
    priceBand: restRow!.priceBand,
    lat: restRow!.lat,
    lng: restRow!.lng,
  };

  const distanceKm = report.pricing.distanceKm ?? 0;
  const eta = estimateDeliveryEta(
    report.eta.maxPrepMinutes ?? 0,
    distanceKm,
  );

  const snapshotHash = computeSnapshotHash({
    cartId: cart.cartId,
    restaurantId: restaurantForSnapshot.id,
    addressId: address.id,
    items: snapshotItems.map((i) => ({
      dishId: i.dishId,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
    })),
    subtotal: report.pricing.subtotal,
    deliveryFee: report.pricing.deliveryFee,
    total: report.pricing.total,
  });

  const cartSnapshot: CartSnapshotRecord = {
    version: 2,
    snapshotHash,
    cartId: cart.cartId,
    restaurant: restaurantForSnapshot,
    address,
    items: snapshotItems,
    lineItemCount: snapshotItems.length,
    itemCount: snapshotItems.reduce((s, i) => s + i.quantity, 0),
    subtotal: report.pricing.subtotal,
    deliveryFee: report.pricing.deliveryFee,
    total: report.pricing.total,
    currency: "INR",
    pricingRules: {
      freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD_INR,
      baseDeliveryFee: BASE_DELIVERY_FEE_INR,
      distanceKm,
    },
    eta,
    constraints: {
      diet: ledger.diet,
      allergens: ledger.declaredAllergens,
      defaultBudget: ledger.maxBudget,
      jainRequired: ledger.jainRequired,
      maxDeliveryMinutes: ledger.maxDeliveryMinutes,
      preferredCuisines: ledger.preferredCuisines,
      cuisinePriority: ledger.cuisinePriority,
      spicePreference: ledger.spicePreference
        ? {
            ...(ledger.spicePreference.min !== undefined
              ? { min: ledger.spicePreference.min }
              : {}),
            ...(ledger.spicePreference.max !== undefined
              ? { max: ledger.spicePreference.max }
              : {}),
            priority: ledger.spicePreference.priority,
          }
        : null,
    },
  };

  const confirmationId = generateConfirmationId();
  const expiresAt = new Date(Date.now() + PREVIEW_TTL_MS);

  // Atomically invalidate prior pending previews/passports, insert new PASS preview & linked OAP.
  const [, , insertedPreviews] = await db.batch([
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
      .update(assurancePassports)
      .set({ validityStatus: "invalidated" })
      .where(
        and(
          eq(assurancePassports.userId, userId),
          eq(assurancePassports.cartId, cart.cartId),
          eq(assurancePassports.validityStatus, "active"),
        ),
      ),
    db
      .insert(orderPreviews)
      .values({
        id: previewId,
        userId,
        cartId: cart.cartId,
        confirmationId,
        cartSnapshot: cartSnapshot as unknown as Record<string, unknown>,
        assuranceReport: passport as unknown as Record<string, unknown>,
        status: "pending",
        expiresAt,
      })
      .returning(),
    db.insert(assurancePassports).values({
      id: passport.passportId,
      userId,
      cartId: cart.cartId,
      orderPreviewId: previewId,
      overallStatus: passport.overallStatus,
      validityStatus: "active",
      engineVersion: passport.engineVersion,
      snapshotHash: passport.snapshotHash,
      passport: passport as unknown as Record<string, unknown>,
    }),
  ]);

  return formatPreviewResponse(insertedPreviews[0]);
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

export async function confirmOrder(
  userId: string,
  confirmationId: string,
  options: { extraConfirmed?: boolean } = {},
) {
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

  // Stored preview must itself have passed OAE
  const storedAssurance = preview.assuranceReport as { overallStatus?: string };
  if (storedAssurance?.overallStatus && storedAssurance.overallStatus !== "PASS") {
    await markPreviewStatusIfPending(preview.id, userId, "invalidated");
    throw new AppError(
      "ASSURANCE_FAILED",
      422,
      "Order preview did not pass Order Assurance verification and cannot be confirmed.",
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
  const currentAddress = await resolveDeliveryAddress(userId, snapshot.address.id);

  // 5. Re-fetch authoritative profile, dishes & restaurant
  const profile = await getUserProfileForSafety(userId);
  const dishRows = await Promise.all(
    snapshotItemsSorted.map(async (snapItem) => ({
      snapItem,
      dish: await getDishById(snapItem.dishId),
    })),
  );

  let recomputedSubtotal = 0;
  for (const { snapItem, dish } of dishRows) {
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

  // 6. Re-run FULL Order Assurance Engine against live DB & current profile constraints
  const [restRow] = await db
    .select({
      id: restaurants.id,
      name: restaurants.name,
      city: restaurants.city,
      cuisine: restaurants.cuisine,
      description: restaurants.description,
      rating: restaurants.rating,
      openHours: restaurants.openHours,
      isOpen: restaurants.isOpen,
      priceBand: restaurants.priceBand,
      lat: restaurants.lat,
      lng: restaurants.lng,
    })
    .from(restaurants)
    .where(eq(restaurants.id, snapshot.restaurant.id))
    .limit(1);

  const ledger = createConstraintLedger({
    userId,
    diet: profile.diet,
    declaredAllergens: profile.allergens,
    jainRequired: profile.diet === "jain" || Boolean(snapshot.constraints.jainRequired),
    maxBudget: profile.defaultBudget,
    maxDeliveryMinutes: snapshot.constraints.maxDeliveryMinutes ?? null,
    preferredCuisines: snapshot.constraints.preferredCuisines ?? [],
    cuisinePriority: snapshot.constraints.cuisinePriority ?? "soft",
    spicePreference: snapshot.constraints.spicePreference ?? null,
    source: "profile",
  });

  const liveReport = evaluateOrderAssurance({
    userId,
    cartId: activeCart.id,
    restaurant: restRow ?? null,
    selectedRestaurantId: snapshot.restaurant.id,
    items: dishRows.map(({ snapItem, dish }) => ({
      dishId: snapItem.dishId,
      quantity: snapItem.quantity,
      dish: dish
        ? {
            id: dish.id,
            restaurantId: dish.restaurantId,
            name: dish.name,
            vegType: dish.vegType,
            jainFriendly: dish.jainFriendly,
            spiceLevel: dish.spiceLevel,
            allergens: dish.allergens,
            price: dish.price,
            prepMinutes: dish.prepMinutes,
            rating: dish.rating,
            exists: true,
            isAvailable: true,
          }
        : null,
    })),
    address: currentAddress,
    ledger,
  });

  if (liveReport.overallStatus !== "PASS") {
    await markPreviewStatusIfPending(preview.id, userId, "invalidated");
    throw mapAssuranceFailureToError(liveReport);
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

  // 7. Enforce HIGH-VALUE ORDER (> ₹2,000) extra explicit confirmation on backend
  // Do NOT consume or invalidate the preview so the user can re-confirm with extraConfirmed: true.
  if (liveReport.requiresExtraConfirmation && options.extraConfirmed !== true) {
    throw new AppError(
      "EXTRA_CONFIRMATION_REQUIRED",
      422,
      `Order total (₹${expectedTotal}) exceeds ₹${HIGH_VALUE_THRESHOLD_INR}. Explicit extra confirmation (extraConfirmed: true) is required before placing this order.`,
    );
  }

  // 8. ATOMIC SINGLE-USE CONFIRMATION CLAIM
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

  // 9. Create order, order_items, and mark cart checked_out atomically via Neon batch transaction.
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
    await db
      .update(orderPreviews)
      .set({ status: "invalidated" })
      .where(eq(orderPreviews.id, preview.id))
      .catch(() => {});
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
