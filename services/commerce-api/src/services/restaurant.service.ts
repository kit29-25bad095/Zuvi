import {
  and,
  asc,
  count,
  db,
  desc,
  eq,
  gte,
  ilike,
  lte,
  or,
  restaurants,
  sql,
} from "@zuvi/database";

export type RestaurantSortBy = "id" | "name" | "rating" | "priceBand";
export type SortOrder = "asc" | "desc";

export interface RestaurantFilters {
  city?: string;
  cuisine?: string;
  q?: string;
  minRating?: number;
  isOpen?: boolean;
  priceBand?: number;
  maxPriceBand?: number;
  sortBy?: RestaurantSortBy;
  sortOrder?: SortOrder;
  page?: number;
  limit?: number;
}

export interface RestaurantListResult {
  restaurants: (typeof restaurants.$inferSelect)[];
  count: number;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore: boolean;
}

function escapeLikePattern(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
}

function getOrderByClause(sortBy: RestaurantSortBy, sortOrder: SortOrder) {
  const direction = sortOrder === "desc" ? desc : asc;

  switch (sortBy) {
    case "name":
      return [direction(restaurants.name), asc(restaurants.id)];
    case "rating":
      return [direction(restaurants.rating), asc(restaurants.id)];
    case "priceBand":
      return [direction(restaurants.priceBand), asc(restaurants.id)];
    case "id":
    default:
      return [direction(restaurants.id)];
  }
}

export async function listRestaurants(
  filters: RestaurantFilters,
): Promise<RestaurantListResult> {
  const conditions = [];

  if (filters.city) {
    conditions.push(sql`lower(${restaurants.city}) = lower(${filters.city})`);
  }

  if (filters.cuisine) {
    conditions.push(
      sql`lower(${restaurants.cuisine}) = lower(${filters.cuisine})`,
    );
  }

  if (filters.q) {
    const pattern = `%${escapeLikePattern(filters.q)}%`;
    conditions.push(
      or(
        ilike(restaurants.name, pattern),
        ilike(restaurants.cuisine, pattern),
        ilike(restaurants.city, pattern),
      ),
    );
  }

  if (filters.minRating !== undefined) {
    conditions.push(gte(restaurants.rating, filters.minRating));
  }

  if (filters.isOpen !== undefined) {
    conditions.push(eq(restaurants.isOpen, filters.isOpen));
  }

  if (filters.priceBand !== undefined) {
    conditions.push(eq(restaurants.priceBand, filters.priceBand));
  }

  if (filters.maxPriceBand !== undefined) {
    conditions.push(lte(restaurants.priceBand, filters.maxPriceBand));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const sortBy: RestaurantSortBy = filters.sortBy ?? "id";
  const sortOrder: SortOrder =
    filters.sortOrder ?? (sortBy === "rating" ? "desc" : "asc");
  const orderByClauses = getOrderByClause(sortBy, sortOrder);

  const countQuery = db
    .select({ total: count() })
    .from(restaurants)
    .where(whereClause);

  const [{ total }] = await countQuery;

  const hasPagination =
    filters.page !== undefined || filters.limit !== undefined;

  if (!hasPagination) {
    const rows = await db
      .select()
      .from(restaurants)
      .where(whereClause)
      .orderBy(...orderByClauses);

    return {
      restaurants: rows,
      count: rows.length,
      total,
      page: 1,
      limit: total,
      totalPages: total > 0 ? 1 : 0,
      hasMore: false,
    };
  }

  const page = filters.page ?? 1;
  const limit = filters.limit ?? 20;
  const offset = (page - 1) * limit;

  const rows = await db
    .select()
    .from(restaurants)
    .where(whereClause)
    .orderBy(...orderByClauses)
    .limit(limit)
    .offset(offset);

  const totalPages = total > 0 ? Math.ceil(total / limit) : 0;

  return {
    restaurants: rows,
    count: rows.length,
    total,
    page,
    limit,
    totalPages,
    hasMore: page < totalPages,
  };
}

export async function getRestaurantById(
  id: string,
): Promise<typeof restaurants.$inferSelect | null> {
  const normalizedId = id.trim().toUpperCase();

  const [restaurant] = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, normalizedId))
    .limit(1);

  return restaurant ?? null;
}
