import {
  and,
  asc,
  count,
  db,
  desc,
  dishes,
  eq,
  gte,
  ilike,
  lte,
  restaurants,
  sql,
} from "@zuvi/database";

export type VegType = "veg" | "egg" | "nonveg";
export type AllergenMetadataStatus = "DECLARED" | "MISSING";
export type DishSortBy =
  | "id"
  | "name"
  | "price"
  | "rating"
  | "spiceLevel"
  | "prepMinutes";
export type SortOrder = "asc" | "desc";

export interface DishFilters {
  restaurantId?: string;
  city?: string;
  cuisine?: string;
  isOpen?: boolean;
  q?: string;
  vegType?: VegType;
  jainFriendly?: boolean;
  minPrice?: number;
  maxPrice?: number;
  spiceLevel?: number;
  minSpice?: number;
  maxSpice?: number;
  minRating?: number;
  maxPrepMinutes?: number;
  containsAllergens?: string[];
  excludeAllergens?: string[];
  includeUnknownAllergens?: boolean;
  sortBy?: DishSortBy;
  sortOrder?: SortOrder;
  page?: number;
  limit?: number;
  paginateByDefault?: boolean;
}

export interface DishRecord {
  id: string;
  restaurantId: string;
  name: string;
  vegType: string;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  allergenMetadataStatus: AllergenMetadataStatus;
  price: number;
  prepMinutes: number;
  rating: number;
}

export interface DishWithRestaurant extends DishRecord {
  restaurant: {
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
  };
}

export interface DishQueryResult<T extends DishRecord = DishRecord> {
  dishes: T[];
  count: number;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore: boolean;
  metadataSummary: {
    declaredAllergenDishes: number;
    missingAllergenDishes: number;
  };
}

function escapeLikePattern(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
}

export function getAllergenMetadataStatus(
  allergens: string[],
): AllergenMetadataStatus {
  return allergens.length > 0 ? "DECLARED" : "MISSING";
}

function getOrderByClause(sortBy: DishSortBy, sortOrder: SortOrder) {
  const direction = sortOrder === "desc" ? desc : asc;

  switch (sortBy) {
    case "name":
      return [direction(dishes.name), asc(dishes.id)];
    case "price":
      return [direction(dishes.price), asc(dishes.id)];
    case "rating":
      return [direction(dishes.rating), asc(dishes.id)];
    case "spiceLevel":
      return [direction(dishes.spiceLevel), asc(dishes.id)];
    case "prepMinutes":
      return [direction(dishes.prepMinutes), asc(dishes.id)];
    case "id":
    default:
      return [direction(dishes.id)];
  }
}

function buildDishConditions(filters: DishFilters) {
  const conditions = [];

  if (filters.restaurantId) {
    conditions.push(eq(dishes.restaurantId, filters.restaurantId.trim().toUpperCase()));
  }

  if (filters.city) {
    conditions.push(sql`lower(${restaurants.city}) = lower(${filters.city})`);
  }

  if (filters.cuisine) {
    conditions.push(sql`lower(${restaurants.cuisine}) = lower(${filters.cuisine})`);
  }

  if (filters.isOpen !== undefined) {
    conditions.push(eq(restaurants.isOpen, filters.isOpen));
  }

  if (filters.q) {
    const pattern = `%${escapeLikePattern(filters.q)}%`;
    conditions.push(ilike(dishes.name, pattern));
  }

  if (filters.vegType) {
    conditions.push(eq(dishes.vegType, filters.vegType));
  }

  if (filters.jainFriendly !== undefined) {
    conditions.push(eq(dishes.jainFriendly, filters.jainFriendly));
  }

  if (filters.minPrice !== undefined) {
    conditions.push(gte(dishes.price, filters.minPrice));
  }

  if (filters.maxPrice !== undefined) {
    conditions.push(lte(dishes.price, filters.maxPrice));
  }

  if (filters.spiceLevel !== undefined) {
    conditions.push(eq(dishes.spiceLevel, filters.spiceLevel));
  }

  if (filters.minSpice !== undefined) {
    conditions.push(gte(dishes.spiceLevel, filters.minSpice));
  }

  if (filters.maxSpice !== undefined) {
    conditions.push(lte(dishes.spiceLevel, filters.maxSpice));
  }

  if (filters.minRating !== undefined) {
    conditions.push(gte(dishes.rating, filters.minRating));
  }

  if (filters.maxPrepMinutes !== undefined) {
    conditions.push(lte(dishes.prepMinutes, filters.maxPrepMinutes));
  }

  if (filters.containsAllergens && filters.containsAllergens.length > 0) {
    for (const allergen of filters.containsAllergens) {
      conditions.push(
        sql`EXISTS (SELECT 1 FROM unnest(${dishes.allergens}) AS a WHERE lower(a) = lower(${allergen}))`,
      );
    }
  }

  if (filters.excludeAllergens && filters.excludeAllergens.length > 0) {
    for (const allergen of filters.excludeAllergens) {
      conditions.push(
        sql`NOT EXISTS (SELECT 1 FROM unnest(${dishes.allergens}) AS a WHERE lower(a) = lower(${allergen}))`,
      );
    }

    // Empty allergen arrays do NOT prove a dish is allergen-free.
    // Only omit them when the caller explicitly sets includeUnknownAllergens=false.
    if (filters.includeUnknownAllergens === false) {
      conditions.push(sql`cardinality(${dishes.allergens}) > 0`);
    }
  } else if (filters.includeUnknownAllergens === false) {
    conditions.push(sql`cardinality(${dishes.allergens}) > 0`);
  }

  return conditions.length > 0 ? and(...conditions) : undefined;
}

function summarizeAllergenMetadata(rows: DishRecord[]) {
  let declaredAllergenDishes = 0;
  let missingAllergenDishes = 0;

  for (const row of rows) {
    if (row.allergenMetadataStatus === "DECLARED") {
      declaredAllergenDishes += 1;
    } else {
      missingAllergenDishes += 1;
    }
  }

  return { declaredAllergenDishes, missingAllergenDishes };
}

export async function queryMenuDishes(
  filters: DishFilters,
): Promise<DishQueryResult<DishRecord>> {
  const whereClause = buildDishConditions(filters);

  const sortBy: DishSortBy = filters.sortBy ?? "id";
  const sortOrder: SortOrder =
    filters.sortOrder ?? (sortBy === "rating" ? "desc" : "asc");
  const orderByClauses = getOrderByClause(sortBy, sortOrder);

  const needsRestaurantJoin =
    filters.city !== undefined ||
    filters.cuisine !== undefined ||
    filters.isOpen !== undefined;

  const baseCountQuery = db
    .select({ total: count() })
    .from(dishes);

  const [{ total }] = needsRestaurantJoin
    ? await baseCountQuery
        .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
        .where(whereClause)
    : await baseCountQuery.where(whereClause);

  const hasPagination =
    filters.page !== undefined || filters.limit !== undefined;
  const shouldPaginate = hasPagination || filters.paginateByDefault === true;

  const page = shouldPaginate ? (filters.page ?? 1) : 1;
  const limit = shouldPaginate ? (filters.limit ?? 50) : total;
  const offset = shouldPaginate ? (page - 1) * limit : 0;

  const baseSelect = db
    .select({
      id: dishes.id,
      restaurantId: dishes.restaurantId,
      name: dishes.name,
      vegType: dishes.vegType,
      jainFriendly: dishes.jainFriendly,
      spiceLevel: dishes.spiceLevel,
      allergens: dishes.allergens,
      price: dishes.price,
      prepMinutes: dishes.prepMinutes,
      rating: dishes.rating,
    })
    .from(dishes);

  const filteredSelect = needsRestaurantJoin
    ? baseSelect
        .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
        .where(whereClause)
        .orderBy(...orderByClauses)
    : baseSelect.where(whereClause).orderBy(...orderByClauses);

  const rows = shouldPaginate
    ? await filteredSelect.limit(limit).offset(offset)
    : await filteredSelect;

  const enrichedRows: DishRecord[] = rows.map((row) => ({
    ...row,
    allergenMetadataStatus: getAllergenMetadataStatus(row.allergens),
  }));

  const totalPages = shouldPaginate
    ? total > 0
      ? Math.ceil(total / limit)
      : 0
    : total > 0
      ? 1
      : 0;

  return {
    dishes: enrichedRows,
    count: enrichedRows.length,
    total,
    page,
    limit,
    totalPages,
    hasMore: shouldPaginate ? page < totalPages : false,
    metadataSummary: summarizeAllergenMetadata(enrichedRows),
  };
}

export async function searchDishes(
  filters: DishFilters,
): Promise<DishQueryResult<DishWithRestaurant>> {
  const whereClause = buildDishConditions(filters);

  const sortBy: DishSortBy = filters.sortBy ?? "id";
  const sortOrder: SortOrder =
    filters.sortOrder ?? (sortBy === "rating" ? "desc" : "asc");
  const orderByClauses = getOrderByClause(sortBy, sortOrder);

  const [{ total }] = await db
    .select({ total: count() })
    .from(dishes)
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(whereClause);

  const page = filters.page ?? 1;
  const limit = filters.limit ?? 50;
  const offset = (page - 1) * limit;

  const rows = await db
    .select({
      id: dishes.id,
      restaurantId: dishes.restaurantId,
      name: dishes.name,
      vegType: dishes.vegType,
      jainFriendly: dishes.jainFriendly,
      spiceLevel: dishes.spiceLevel,
      allergens: dishes.allergens,
      price: dishes.price,
      prepMinutes: dishes.prepMinutes,
      rating: dishes.rating,
      restaurant: {
        id: restaurants.id,
        name: restaurants.name,
        city: restaurants.city,
        cuisine: restaurants.cuisine,
        rating: restaurants.rating,
        openHours: restaurants.openHours,
        isOpen: restaurants.isOpen,
        priceBand: restaurants.priceBand,
        lat: restaurants.lat,
        lng: restaurants.lng,
      },
    })
    .from(dishes)
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(whereClause)
    .orderBy(...orderByClauses)
    .limit(limit)
    .offset(offset);

  const enrichedRows: DishWithRestaurant[] = rows.map((row) => ({
    ...row,
    allergenMetadataStatus: getAllergenMetadataStatus(row.allergens),
  }));

  const totalPages = total > 0 ? Math.ceil(total / limit) : 0;

  return {
    dishes: enrichedRows,
    count: enrichedRows.length,
    total,
    page,
    limit,
    totalPages,
    hasMore: page < totalPages,
    metadataSummary: summarizeAllergenMetadata(enrichedRows),
  };
}

export async function getDishById(
  id: string,
): Promise<DishWithRestaurant | null> {
  const normalizedId = id.trim().toUpperCase();

  const [row] = await db
    .select({
      id: dishes.id,
      restaurantId: dishes.restaurantId,
      name: dishes.name,
      vegType: dishes.vegType,
      jainFriendly: dishes.jainFriendly,
      spiceLevel: dishes.spiceLevel,
      allergens: dishes.allergens,
      price: dishes.price,
      prepMinutes: dishes.prepMinutes,
      rating: dishes.rating,
      restaurant: {
        id: restaurants.id,
        name: restaurants.name,
        city: restaurants.city,
        cuisine: restaurants.cuisine,
        rating: restaurants.rating,
        openHours: restaurants.openHours,
        isOpen: restaurants.isOpen,
        priceBand: restaurants.priceBand,
        lat: restaurants.lat,
        lng: restaurants.lng,
      },
    })
    .from(dishes)
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(dishes.id, normalizedId))
    .limit(1);

  if (!row) {
    return null;
  }

  return {
    ...row,
    allergenMetadataStatus: getAllergenMetadataStatus(row.allergens),
  };
}
