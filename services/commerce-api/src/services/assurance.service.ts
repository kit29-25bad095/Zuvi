import {
  addresses,
  and,
  asc,
  assurancePassports,
  cartItems,
  carts,
  db,
  desc,
  dishes,
  eq,
  restaurants,
} from "@zuvi/database";
import {
  createConstraintLedger,
  evaluateOrderAssurance,
  generateOrderAssurancePassport,
  mergeConstraintLedger,
  type AssuranceEvaluationInput,
  type AssuranceReport,
  type ConstraintLedger,
  type ConstraintMergeInput,
  type DeliveryAddressInput,
  type OrderAssurancePassport,
  type RestaurantCandidate,
} from "@zuvi/order-assurance";
import { AppError } from "../utils/errors.js";
import { getUserProfileForSafety } from "./cart.service.js";

export interface EvaluateAssuranceOptions {
  addressId?: string;
  constraints?: ConstraintMergeInput;
  orderPreviewId?: string | null;
  persist?: boolean;
}

export interface EvaluatedAssuranceBundle {
  cartId: string | null;
  restaurant: RestaurantCandidate | null;
  address: DeliveryAddressInput | null;
  ledger: ConstraintLedger;
  report: AssuranceReport;
  passport: OrderAssurancePassport;
}

export async function buildEvaluationInputForUser(
  userId: string,
  options: { addressId?: string; constraints?: ConstraintMergeInput; orderPreviewId?: string | null } = {},
): Promise<{
  input: AssuranceEvaluationInput;
  restaurant: RestaurantCandidate | null;
  address: DeliveryAddressInput | null;
  ledger: ConstraintLedger;
  cartId: string | null;
}> {
  const profile = await getUserProfileForSafety(userId);

  let ledger = createConstraintLedger({
    userId,
    diet: profile.diet,
    declaredAllergens: profile.allergens,
    jainRequired: profile.diet === "jain",
    maxBudget: profile.defaultBudget,
    source: "profile",
  });

  if (options.constraints) {
    ledger = mergeConstraintLedger(ledger, {
      ...options.constraints,
      source: options.constraints.source ?? "conversation",
    });
  }

  // Load delivery address (optional addressId, else default address)
  const addressCondition = options.addressId
    ? and(eq(addresses.id, options.addressId), eq(addresses.userId, userId))
    : and(eq(addresses.userId, userId), eq(addresses.isDefault, true));

  const [addressRow] = await db
    .select({
      id: addresses.id,
      label: addresses.label,
      addressLine: addresses.addressLine,
      city: addresses.city,
      latitude: addresses.latitude,
      longitude: addresses.longitude,
    })
    .from(addresses)
    .where(addressCondition)
    .limit(1);

  if (options.addressId && !addressRow) {
    throw new AppError(
      "ADDRESS_NOT_FOUND",
      404,
      "Specified delivery address was not found",
    );
  }

  const address: DeliveryAddressInput | null = addressRow ?? null;

  // Load active cart + authoritative dishes + restaurant (including untrusted description solely for catalogue validator inspection)
  const [activeCart] = await db
    .select({ id: carts.id })
    .from(carts)
    .where(and(eq(carts.userId, userId), eq(carts.status, "active")))
    .limit(1);

  if (!activeCart) {
    const input: AssuranceEvaluationInput = {
      userId,
      cartId: null,
      restaurant: null,
      items: [],
      address,
      ledger,
      orderPreviewId: options.orderPreviewId ?? null,
    };
    return { input, restaurant: null, address, ledger, cartId: null };
  }

  const rows = await db
    .select({
      dishId: cartItems.dishId,
      quantity: cartItems.quantity,
      dishExistsId: dishes.id,
      dishRestaurantId: dishes.restaurantId,
      dishName: dishes.name,
      vegType: dishes.vegType,
      jainFriendly: dishes.jainFriendly,
      spiceLevel: dishes.spiceLevel,
      allergens: dishes.allergens,
      price: dishes.price,
      prepMinutes: dishes.prepMinutes,
      dishRating: dishes.rating,
      restaurantId: restaurants.id,
      restaurantName: restaurants.name,
      restaurantCity: restaurants.city,
      restaurantCuisine: restaurants.cuisine,
      restaurantDescription: restaurants.description,
      restaurantRating: restaurants.rating,
      restaurantOpenHours: restaurants.openHours,
      restaurantIsOpen: restaurants.isOpen,
      restaurantPriceBand: restaurants.priceBand,
      restaurantLat: restaurants.lat,
      restaurantLng: restaurants.lng,
    })
    .from(cartItems)
    .leftJoin(dishes, eq(cartItems.dishId, dishes.id))
    .leftJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(cartItems.cartId, activeCart.id))
    .orderBy(asc(cartItems.createdAt), asc(cartItems.id));

  const firstWithRestaurant = rows.find((r) => r.restaurantId !== null);
  const restaurant: RestaurantCandidate | null =
    firstWithRestaurant && firstWithRestaurant.restaurantId
      ? {
          id: firstWithRestaurant.restaurantId,
          name: firstWithRestaurant.restaurantName!,
          city: firstWithRestaurant.restaurantCity!,
          cuisine: firstWithRestaurant.restaurantCuisine!,
          description: firstWithRestaurant.restaurantDescription,
          rating: firstWithRestaurant.restaurantRating!,
          openHours: firstWithRestaurant.restaurantOpenHours!,
          isOpen: firstWithRestaurant.restaurantIsOpen!,
          priceBand: firstWithRestaurant.restaurantPriceBand!,
          lat: firstWithRestaurant.restaurantLat!,
          lng: firstWithRestaurant.restaurantLng!,
        }
      : null;

  const items = rows.map((row) => ({
    dishId: row.dishId,
    quantity: row.quantity,
    dish: row.dishExistsId
      ? {
          id: row.dishExistsId,
          restaurantId: row.dishRestaurantId!,
          name: row.dishName!,
          vegType: row.vegType!,
          jainFriendly: row.jainFriendly!,
          spiceLevel: row.spiceLevel!,
          allergens: row.allergens,
          price: row.price!,
          prepMinutes: row.prepMinutes!,
          rating: row.dishRating!,
          exists: true,
          isAvailable: true,
        }
      : null,
  }));

  const input: AssuranceEvaluationInput = {
    userId,
    cartId: activeCart.id,
    restaurant,
    items,
    address,
    ledger,
    orderPreviewId: options.orderPreviewId ?? null,
  };

  return { input, restaurant, address, ledger, cartId: activeCart.id };
}

export async function evaluateCartAssurance(
  userId: string,
  options: EvaluateAssuranceOptions = {},
): Promise<EvaluatedAssuranceBundle> {
  const { input, restaurant, address, ledger, cartId } =
    await buildEvaluationInputForUser(userId, options);

  const report = evaluateOrderAssurance(input);
  const passport = generateOrderAssurancePassport(input, report);

  if (options.persist !== false) {
    await db.insert(assurancePassports).values({
      id: passport.passportId,
      userId,
      cartId,
      orderPreviewId: options.orderPreviewId ?? null,
      overallStatus: passport.overallStatus,
      validityStatus: "active",
      engineVersion: passport.engineVersion,
      snapshotHash: passport.snapshotHash,
      passport: passport as unknown as Record<string, unknown>,
    });
  }

  return { cartId, restaurant, address, ledger, report, passport };
}

export async function getPassportByIdForUser(
  userId: string,
  passportId: string,
) {
  const [row] = await db
    .select()
    .from(assurancePassports)
    .where(
      and(
        eq(assurancePassports.id, passportId),
        eq(assurancePassports.userId, userId),
      ),
    )
    .limit(1);

  if (!row) {
    throw new AppError(
      "PASSPORT_NOT_FOUND",
      404,
      "Order Assurance Passport not found",
    );
  }

  return {
    passportId: row.id,
    validityStatus: row.validityStatus,
    overallStatus: row.overallStatus,
    engineVersion: row.engineVersion,
    orderPreviewId: row.orderPreviewId,
    createdAt: row.createdAt,
    passport: row.passport,
  };
}

export async function getCurrentCartAssurance(userId: string) {
  const [activeCart] = await db
    .select({ id: carts.id })
    .from(carts)
    .where(and(eq(carts.userId, userId), eq(carts.status, "active")))
    .limit(1);

  if (!activeCart) {
    return null;
  }

  const [latest] = await db
    .select()
    .from(assurancePassports)
    .where(
      and(
        eq(assurancePassports.userId, userId),
        eq(assurancePassports.cartId, activeCart.id),
        eq(assurancePassports.validityStatus, "active"),
      ),
    )
    .orderBy(desc(assurancePassports.createdAt))
    .limit(1);

  if (!latest) {
    return null;
  }

  return {
    passportId: latest.id,
    validityStatus: latest.validityStatus,
    overallStatus: latest.overallStatus,
    engineVersion: latest.engineVersion,
    orderPreviewId: latest.orderPreviewId,
    createdAt: latest.createdAt,
    passport: latest.passport,
  };
}
