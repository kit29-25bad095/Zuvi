import {
  and,
  asc,
  cartItems,
  carts,
  db,
  dishes,
  eq,
  inArray,
  orderPreviews,
  restaurants,
  sql,
  userProfiles,
} from "@zuvi/database";
import { AppError } from "../utils/errors.js";
import {
  getAllergenMetadataStatus,
  getDishById,
  type AllergenMetadataStatus,
  type DishWithRestaurant,
} from "./dish.service.js";

const MAX_ITEM_QUANTITY = 99;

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

export interface CartSummaryView {
  cartId: string | null;
  status: "active" | "empty";
  restaurant: CartRestaurantInfo | null;
  lineItemCount: number;
  itemCount: number;
  subtotal: number;
  currency: "INR";
  maxPrepMinutes: number;
  hasUncertainAllergenMetadata: boolean;
  allergenSafetyNote?: string;
}

export interface UserProfileSafety {
  diet: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens: string[];
  defaultBudget: number | null;
}

function normalizeAllergenList(allergens: string[]): string[] {
  return [...new Set(allergens.map((item) => item.trim().toLowerCase()).filter(Boolean))];
}

export function validateDishForUserProfile(
  dish: DishWithRestaurant,
  profile: UserProfileSafety,
): void {
  // 1. Definite diet violations (BLOCK)
  switch (profile.diet) {
    case "veg":
      if (dish.vegType !== "veg") {
        throw new AppError(
          "DIET_RESTRICTION",
          422,
          `Dish '${dish.name}' (${dish.id}) is '${dish.vegType}' and does not match your vegetarian diet preference.`,
        );
      }
      break;
    case "jain":
      if (dish.vegType !== "veg" || !dish.jainFriendly) {
        throw new AppError(
          "DIET_RESTRICTION",
          422,
          `Dish '${dish.name}' (${dish.id}) is not verified as Jain-friendly vegetarian.`,
        );
      }
      break;
    case "eggetarian":
      if (dish.vegType === "nonveg") {
        throw new AppError(
          "DIET_RESTRICTION",
          422,
          `Dish '${dish.name}' (${dish.id}) is non-vegetarian and does not match your eggetarian diet preference.`,
        );
      }
      break;
    case "nonveg":
      break;
  }

  // 2. Allergen safety checks
  const userAllergens = normalizeAllergenList(profile.allergens);
  if (userAllergens.length === 0) {
    return;
  }

  const dishAllergens = normalizeAllergenList(dish.allergens);
  const matchedAllergens = dishAllergens.filter((allergen) =>
    userAllergens.includes(allergen),
  );

  // Definite allergen violation (BLOCK)
  if (matchedAllergens.length > 0) {
    throw new AppError(
      "ALLERGEN_RESTRICTION",
      422,
      `Dish '${dish.name}' (${dish.id}) contains restricted allergen(s): ${matchedAllergens.join(", ")}.`,
    );
  }

  // Empty allergen array does NOT prove the dish is allergen-free (UNCERTAIN)
  if (dishAllergens.length === 0) {
    throw new AppError(
      "UNCERTAIN_ALLERGEN_METADATA",
      422,
      `Dish '${dish.name}' (${dish.id}) has missing allergen metadata and cannot be verified safe for your allergen restrictions.`,
    );
  }
}

export async function getUserProfileForSafety(userId: string): Promise<UserProfileSafety> {
  const [profile] = await db
    .select({
      diet: userProfiles.diet,
      allergens: userProfiles.allergens,
      defaultBudget: userProfiles.defaultBudget,
    })
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId))
    .limit(1);

  if (!profile) {
    throw new AppError("PROFILE_NOT_FOUND", 404, "User profile not found");
  }

  return profile;
}

async function findActiveCart(userId: string): Promise<{ id: string } | null> {
  const [cart] = await db
    .select({ id: carts.id })
    .from(carts)
    .where(and(eq(carts.userId, userId), eq(carts.status, "active")))
    .limit(1);

  return cart ?? null;
}

async function getOrCreateActiveCart(userId: string): Promise<{ id: string }> {
  const existing = await findActiveCart(userId);
  if (existing) {
    return existing;
  }

  // Atomic insert guarded by partial unique index carts_user_active_unique_idx.
  const inserted = await db
    .insert(carts)
    .values({ userId, status: "active" })
    .onConflictDoNothing()
    .returning({ id: carts.id });

  if (inserted.length > 0) {
    return inserted[0];
  }

  // Another concurrent request created the active cart first.
  const winner = await findActiveCart(userId);
  if (!winner) {
    throw new AppError(
      "CART_STATE_CONFLICT",
      409,
      "Could not initialize active cart due to a concurrent state change",
    );
  }

  return winner;
}

function buildEmptyCart(cartId: string | null): CartView {
  return {
    cartId,
    status: "empty",
    restaurant: null,
    items: [],
    lineItemCount: 0,
    itemCount: 0,
    subtotal: 0,
    currency: "INR",
    maxPrepMinutes: 0,
    hasUncertainAllergenMetadata: false,
  };
}

function buildInvalidatePreviewsQuery(userId: string, cartId: string) {
  return db
    .update(orderPreviews)
    .set({ status: "invalidated" })
    .where(
      and(
        eq(orderPreviews.userId, userId),
        eq(orderPreviews.cartId, cartId),
        inArray(orderPreviews.status, ["pending", "confirmed"]),
      ),
    );
}

export async function getActiveCart(userId: string): Promise<CartView> {
  const activeCart = await findActiveCart(userId);
  if (!activeCart) {
    return buildEmptyCart(null);
  }

  const rows = await db
    .select({
      itemId: cartItems.id,
      dishId: dishes.id,
      dishName: dishes.name,
      vegType: dishes.vegType,
      jainFriendly: dishes.jainFriendly,
      spiceLevel: dishes.spiceLevel,
      allergens: dishes.allergens,
      prepMinutes: dishes.prepMinutes,
      rating: dishes.rating,
      unitPrice: dishes.price,
      quantity: cartItems.quantity,
      restaurantId: restaurants.id,
      restaurantName: restaurants.name,
      restaurantCity: restaurants.city,
      restaurantCuisine: restaurants.cuisine,
      restaurantRating: restaurants.rating,
      restaurantOpenHours: restaurants.openHours,
      restaurantIsOpen: restaurants.isOpen,
      restaurantPriceBand: restaurants.priceBand,
      restaurantLat: restaurants.lat,
      restaurantLng: restaurants.lng,
    })
    .from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(cartItems.cartId, activeCart.id))
    .orderBy(asc(cartItems.createdAt), asc(cartItems.id));

  if (rows.length === 0) {
    return buildEmptyCart(activeCart.id);
  }

  const first = rows[0];
  const restaurant: CartRestaurantInfo = {
    id: first.restaurantId,
    name: first.restaurantName,
    city: first.restaurantCity,
    cuisine: first.restaurantCuisine,
    rating: first.restaurantRating,
    openHours: first.restaurantOpenHours,
    isOpen: first.restaurantIsOpen,
    priceBand: first.restaurantPriceBand,
    lat: first.restaurantLat,
    lng: first.restaurantLng,
  };

  let itemCount = 0;
  let subtotal = 0;
  let maxPrepMinutes = 0;
  let hasUncertainAllergenMetadata = false;

  const items: CartItemView[] = rows.map((row) => {
    const allergenMetadataStatus = getAllergenMetadataStatus(row.allergens);
    const lineTotal = row.unitPrice * row.quantity;

    itemCount += row.quantity;
    subtotal += lineTotal;
    if (row.prepMinutes > maxPrepMinutes) {
      maxPrepMinutes = row.prepMinutes;
    }
    if (allergenMetadataStatus === "MISSING") {
      hasUncertainAllergenMetadata = true;
    }

    return {
      id: row.itemId,
      dishId: row.dishId,
      name: row.dishName,
      vegType: row.vegType,
      jainFriendly: row.jainFriendly,
      spiceLevel: row.spiceLevel,
      allergens: row.allergens,
      allergenMetadataStatus,
      prepMinutes: row.prepMinutes,
      rating: row.rating,
      unitPrice: row.unitPrice,
      quantity: row.quantity,
      lineTotal,
    };
  });

  return {
    cartId: activeCart.id,
    status: "active",
    restaurant,
    items,
    lineItemCount: items.length,
    itemCount,
    subtotal,
    currency: "INR",
    maxPrepMinutes,
    hasUncertainAllergenMetadata,
    ...(hasUncertainAllergenMetadata
      ? {
          allergenSafetyNote:
            "One or more items have empty allergen metadata, which does NOT prove they are allergen-free.",
        }
      : {}),
  };
}

export async function getCartSummary(userId: string): Promise<CartSummaryView> {
  const cart = await getActiveCart(userId);
  return {
    cartId: cart.cartId,
    status: cart.status,
    restaurant: cart.restaurant,
    lineItemCount: cart.lineItemCount,
    itemCount: cart.itemCount,
    subtotal: cart.subtotal,
    currency: cart.currency,
    maxPrepMinutes: cart.maxPrepMinutes,
    hasUncertainAllergenMetadata: cart.hasUncertainAllergenMetadata,
    ...(cart.allergenSafetyNote
      ? { allergenSafetyNote: cart.allergenSafetyNote }
      : {}),
  };
}

export async function addItemToCart(
  userId: string,
  input: { dishId: string; quantity: number },
): Promise<{ cart: CartView; item: CartItemView }> {
  const normalizedDishId = input.dishId.trim().toUpperCase();

  // 1. Validate dish existence & authoritative DB metadata
  const dish = await getDishById(normalizedDishId);
  if (!dish) {
    throw new AppError(
      "DISH_NOT_FOUND",
      404,
      `Dish '${normalizedDishId}' not found`,
    );
  }

  // 2. Validate restaurant availability
  if (!dish.restaurant.isOpen) {
    throw new AppError(
      "RESTAURANT_CLOSED",
      409,
      `Restaurant '${dish.restaurant.name}' (${dish.restaurant.id}) is currently closed and cannot accept items.`,
    );
  }

  // 3. Enforce diet & allergen protection deterministically
  const profile = await getUserProfileForSafety(userId);
  validateDishForUserProfile(dish, profile);

  // 4. Get or atomically create the user's single active cart
  const cart = await getOrCreateActiveCart(userId);

  // 5. Check existing cart items for single-restaurant consistency & quantity limit
  const existingRows = await db
    .select({
      itemId: cartItems.id,
      dishId: cartItems.dishId,
      quantity: cartItems.quantity,
      restaurantId: dishes.restaurantId,
      restaurantName: restaurants.name,
    })
    .from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(cartItems.cartId, cart.id));

  if (existingRows.length > 0) {
    const existingRestaurantId = existingRows[0].restaurantId;
    const existingRestaurantName = existingRows[0].restaurantName;
    if (existingRestaurantId !== dish.restaurantId) {
      throw new AppError(
        "RESTAURANT_MISMATCH",
        409,
        `Your cart already contains items from '${existingRestaurantName}' (${existingRestaurantId}). Clear your cart before adding dishes from '${dish.restaurant.name}' (${dish.restaurantId}).`,
      );
    }

    const existingSameDish = existingRows.find((r) => r.dishId === dish.id);
    if (existingSameDish && existingSameDish.quantity + input.quantity > MAX_ITEM_QUANTITY) {
      throw new AppError(
        "INVALID_QUANTITY",
        400,
        `Total quantity for '${dish.name}' cannot exceed ${MAX_ITEM_QUANTITY}.`,
      );
    }
  }

  // 6. Atomically upsert item, bump cart updatedAt, and invalidate stale order previews
  const now = new Date();
  await db.batch([
    db
      .insert(cartItems)
      .values({
        cartId: cart.id,
        dishId: dish.id,
        quantity: input.quantity,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [cartItems.cartId, cartItems.dishId],
        set: {
          quantity: sql`${cartItems.quantity} + ${input.quantity}`,
          updatedAt: now,
        },
      }),
    db
      .update(carts)
      .set({ updatedAt: now })
      .where(eq(carts.id, cart.id)),
    buildInvalidatePreviewsQuery(userId, cart.id),
  ]);

  const updatedCart = await getActiveCart(userId);
  const item = updatedCart.items.find((i) => i.dishId === dish.id);
  if (!item) {
    throw new AppError(
      "CART_STATE_CONFLICT",
      409,
      "Cart item could not be retrieved after update",
    );
  }

  return { cart: updatedCart, item };
}

export async function updateCartItemQuantity(
  userId: string,
  itemId: string,
  quantity: number,
): Promise<{ cart: CartView; item: CartItemView }> {
  const [existing] = await db
    .select({
      itemId: cartItems.id,
      cartId: cartItems.cartId,
      dishId: cartItems.dishId,
      restaurantId: restaurants.id,
      restaurantName: restaurants.name,
      restaurantIsOpen: restaurants.isOpen,
    })
    .from(cartItems)
    .innerJoin(carts, eq(cartItems.cartId, carts.id))
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(
      and(
        eq(cartItems.id, itemId),
        eq(carts.userId, userId),
        eq(carts.status, "active"),
      ),
    )
    .limit(1);

  if (!existing) {
    throw new AppError(
      "CART_ITEM_NOT_FOUND",
      404,
      "Cart item not found",
    );
  }

  if (!existing.restaurantIsOpen) {
    throw new AppError(
      "RESTAURANT_CLOSED",
      409,
      `Restaurant '${existing.restaurantName}' (${existing.restaurantId}) is currently closed.`,
    );
  }

  const now = new Date();
  await db.batch([
    db
      .update(cartItems)
      .set({ quantity, updatedAt: now })
      .where(
        and(eq(cartItems.id, itemId), eq(cartItems.cartId, existing.cartId)),
      ),
    db
      .update(carts)
      .set({ updatedAt: now })
      .where(eq(carts.id, existing.cartId)),
    buildInvalidatePreviewsQuery(userId, existing.cartId),
  ]);

  const updatedCart = await getActiveCart(userId);
  const item = updatedCart.items.find((i) => i.id === itemId);
  if (!item) {
    throw new AppError(
      "CART_ITEM_NOT_FOUND",
      404,
      "Cart item not found after update",
    );
  }

  return { cart: updatedCart, item };
}

export async function removeCartItem(
  userId: string,
  itemId: string,
): Promise<{ cart: CartView; deletedItemId: string }> {
  const [existing] = await db
    .select({
      itemId: cartItems.id,
      cartId: cartItems.cartId,
    })
    .from(cartItems)
    .innerJoin(carts, eq(cartItems.cartId, carts.id))
    .where(
      and(
        eq(cartItems.id, itemId),
        eq(carts.userId, userId),
        eq(carts.status, "active"),
      ),
    )
    .limit(1);

  if (!existing) {
    throw new AppError(
      "CART_ITEM_NOT_FOUND",
      404,
      "Cart item not found",
    );
  }

  const now = new Date();
  await db.batch([
    db
      .delete(cartItems)
      .where(
        and(eq(cartItems.id, itemId), eq(cartItems.cartId, existing.cartId)),
      ),
    db
      .update(carts)
      .set({ updatedAt: now })
      .where(eq(carts.id, existing.cartId)),
    buildInvalidatePreviewsQuery(userId, existing.cartId),
  ]);

  const updatedCart = await getActiveCart(userId);
  return { cart: updatedCart, deletedItemId: itemId };
}

export async function clearActiveCart(
  userId: string,
): Promise<{ cart: CartView; clearedItemsCount: number }> {
  const activeCart = await findActiveCart(userId);
  if (!activeCart) {
    return {
      cart: buildEmptyCart(null),
      clearedItemsCount: 0,
    };
  }

  const now = new Date();
  const [deletedRows] = await db.batch([
    db
      .delete(cartItems)
      .where(eq(cartItems.cartId, activeCart.id))
      .returning({ id: cartItems.id }),
    db
      .update(carts)
      .set({ updatedAt: now })
      .where(eq(carts.id, activeCart.id)),
    buildInvalidatePreviewsQuery(userId, activeCart.id),
  ]);

  return {
    cart: buildEmptyCart(activeCart.id),
    clearedItemsCount: deletedRows.length,
  };
}
