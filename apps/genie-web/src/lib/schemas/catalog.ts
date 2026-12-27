import { z } from "zod";

export const restaurantIdSchema = z
  .string()
  .trim()
  .min(1, "Restaurant ID is required.")
  .max(10, "Restaurant ID is too long.")
  .regex(/^[A-Za-z0-9_-]+$/, "Restaurant ID contains invalid characters.");

export const dishIdSchema = z
  .string()
  .trim()
  .min(1, "Dish ID is required.")
  .max(10, "Dish ID is too long.")
  .regex(/^[A-Za-z0-9_-]+$/, "Dish ID contains invalid characters.");

const booleanQueryParam = z.enum(["true", "false"]);

const boundedIntParam = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, `${label} must be a whole number.`)
    .transform((v) => Number.parseInt(v, 10))
    .refine((n) => n >= min && n <= max, {
      message: `${label} must be between ${min} and ${max}.`,
    });

const boundedNumberParam = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(1)
    .refine((v) => Number.isFinite(Number(v)), {
      message: `${label} must be a valid number.`,
    })
    .transform((v) => Number(v))
    .refine((n) => n >= min && n <= max, {
      message: `${label} must be between ${min} and ${max}.`,
    });

const allergenListParam = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine(
    (val) =>
      val
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
        .every((item) => /^[a-z_]+$/.test(item)),
    { message: "Allergens must contain only lowercase letters and underscores." }
  );

export const restaurantQuerySchema = z
  .object({
    city: z.string().trim().min(1).max(100).optional(),
    cuisine: z.string().trim().min(1).max(100).optional(),
    q: z.string().trim().min(1).max(100).optional(),
    minRating: boundedNumberParam(0, 5, "minRating").optional(),
    isOpen: booleanQueryParam.optional(),
    priceBand: boundedIntParam(1, 4, "priceBand").optional(),
    maxPriceBand: boundedIntParam(1, 4, "maxPriceBand").optional(),
    sortBy: z.enum(["id", "name", "rating", "priceBand"]).optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
    page: boundedIntParam(1, 1000, "page").optional(),
    limit: boundedIntParam(1, 120, "limit").optional(),
  })
  .strict();

const baseDishQueryShape = {
  q: z.string().trim().min(1).max(100).optional(),
  vegType: z.enum(["veg", "egg", "nonveg"]).optional(),
  jainFriendly: booleanQueryParam.optional(),
  minPrice: boundedIntParam(0, 100000, "minPrice").optional(),
  maxPrice: boundedIntParam(0, 100000, "maxPrice").optional(),
  spiceLevel: boundedIntParam(0, 5, "spiceLevel").optional(),
  minSpice: boundedIntParam(0, 5, "minSpice").optional(),
  maxSpice: boundedIntParam(0, 5, "maxSpice").optional(),
  minRating: boundedNumberParam(0, 5, "minRating").optional(),
  maxPrepMinutes: boundedIntParam(1, 240, "maxPrepMinutes").optional(),
  containsAllergen: allergenListParam.optional(),
  excludeAllergen: allergenListParam.optional(),
  includeUnknownAllergens: booleanQueryParam.optional(),
  sortBy: z.enum(["id", "name", "price", "rating", "spiceLevel", "prepMinutes"]).optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
  page: boundedIntParam(1, 1000, "page").optional(),
  limit: boundedIntParam(1, 200, "limit").optional(),
};

function refineDishRanges(
  data: {
    minPrice?: number;
    maxPrice?: number;
    minSpice?: number;
    maxSpice?: number;
  },
  ctx: z.RefinementCtx
) {
  if (data.minPrice !== undefined && data.maxPrice !== undefined && data.minPrice > data.maxPrice) {
    ctx.addIssue({
      code: "custom",
      path: ["minPrice"],
      message: "minPrice cannot exceed maxPrice.",
    });
  }
  if (data.minSpice !== undefined && data.maxSpice !== undefined && data.minSpice > data.maxSpice) {
    ctx.addIssue({
      code: "custom",
      path: ["minSpice"],
      message: "minSpice cannot exceed maxSpice.",
    });
  }
}

export const menuQuerySchema = z.object(baseDishQueryShape).strict().superRefine(refineDishRanges);

export const dishSearchQuerySchema = z
  .object({
    restaurantId: restaurantIdSchema.optional(),
    city: z.string().trim().min(1).max(100).optional(),
    cuisine: z.string().trim().min(1).max(100).optional(),
    isOpen: booleanQueryParam.optional(),
    ...baseDishQueryShape,
  })
  .strict()
  .superRefine(refineDishRanges);

export type VegType = "veg" | "egg" | "nonveg";
export type AllergenMetadataStatus = "DECLARED" | "MISSING";

export interface RestaurantSummary {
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

export interface RestaurantRecord extends RestaurantSummary {
  description: string;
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
  restaurant: RestaurantSummary;
}

export interface MetadataSummary {
  declaredAllergenDishes: number;
  missingAllergenDishes: number;
}

export interface RestaurantListResponse {
  success: true;
  count: number;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore: boolean;
  restaurants: RestaurantRecord[];
}

export interface MenuResponse {
  success: true;
  restaurant: RestaurantSummary;
  count: number;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore: boolean;
  metadataSummary: MetadataSummary;
  allergenSafetyNote?: string;
  dishes: DishRecord[];
}

export interface DishSearchResponse {
  success: true;
  count: number;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore: boolean;
  metadataSummary: MetadataSummary;
  allergenSafetyNote?: string;
  dishes: DishWithRestaurant[];
}

export function extractQueryRecord(
  searchParams: URLSearchParams
): Record<string, string> {
  const record: Record<string, string> = {};
  for (const [key, value] of searchParams.entries()) {
    const trimmed = value.trim();
    if (trimmed.length > 0 && !(key in record)) {
      record[key] = trimmed;
    }
  }
  return record;
}

export function formatPriceBand(band: number): string {
  const clamped = Math.max(1, Math.min(4, Math.round(band)));
  return "₹".repeat(clamped);
}
