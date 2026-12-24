import { Router } from "express";
import { z } from "zod";
import { getDishById, searchDishes } from "../services/dish.service.js";

const router = Router();

export const booleanQueryParam = z
  .enum(["true", "false"])
  .transform((value) => value === "true");

export const intRangeParam = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, `${label} must be a non-negative integer`)
    .transform((val) => Number.parseInt(val, 10))
    .refine((num) => num >= min && num <= max, {
      message: `${label} must be between ${min} and ${max}`,
    });

export const finiteNumberParam = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} cannot be empty`)
    .refine((val) => !Number.isNaN(Number(val)) && Number.isFinite(Number(val)), {
      message: `${label} must be a valid number`,
    })
    .transform((val) => Number(val))
    .refine((num) => num >= min && num <= max, {
      message: `${label} must be between ${min} and ${max}`,
    });

export const allergenListParam = z
  .string()
  .trim()
  .min(1, "Allergen filter cannot be empty")
  .max(200, "Allergen filter is too long")
  .transform((val) =>
    [
      ...new Set(
        val
          .split(",")
          .map((item) => item.trim().toLowerCase())
          .filter(Boolean),
      ),
    ],
  )
  .refine((list) => list.length > 0, {
    message: "At least one allergen must be provided",
  })
  .refine((list) => list.every((item) => /^[a-z_]+$/.test(item)), {
    message: "Allergens must contain only letters and underscores",
  });

export const vegTypeParam = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.enum(["veg", "egg", "nonveg"]));

export const dishIdParamSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1, "Dish ID is required")
    .max(10, "Dish ID is too long")
    .regex(/^[A-Za-z0-9_-]+$/, "Dish ID contains invalid characters"),
});

export const baseDishFilterShape = {
  q: z.string().trim().min(1).max(100).optional(),
  search: z.string().trim().min(1).max(100).optional(),
  vegType: vegTypeParam.optional(),
  jainFriendly: booleanQueryParam.optional(),
  minPrice: intRangeParam(0, 100000, "minPrice").optional(),
  maxPrice: intRangeParam(0, 100000, "maxPrice").optional(),
  spiceLevel: intRangeParam(0, 5, "spiceLevel").optional(),
  minSpice: intRangeParam(0, 5, "minSpice").optional(),
  maxSpice: intRangeParam(0, 5, "maxSpice").optional(),
  minRating: finiteNumberParam(0, 5, "minRating").optional(),
  maxPrepMinutes: intRangeParam(1, 240, "maxPrepMinutes").optional(),
  containsAllergen: allergenListParam.optional(),
  excludeAllergen: allergenListParam.optional(),
  includeUnknownAllergens: booleanQueryParam.optional(),
  sortBy: z
    .enum(["id", "name", "price", "rating", "spiceLevel", "prepMinutes"])
    .optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
  page: intRangeParam(1, 1000, "page").optional(),
  limit: intRangeParam(1, 200, "limit").optional(),
};

export function validateDishRanges<
  T extends {
    minPrice?: number;
    maxPrice?: number;
    minSpice?: number;
    maxSpice?: number;
  },
>(data: T, ctx: z.RefinementCtx) {
  if (
    data.minPrice !== undefined &&
    data.maxPrice !== undefined &&
    data.minPrice > data.maxPrice
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["minPrice"],
      message: "minPrice cannot be greater than maxPrice",
    });
  }

  if (
    data.minSpice !== undefined &&
    data.maxSpice !== undefined &&
    data.minSpice > data.maxSpice
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["minSpice"],
      message: "minSpice cannot be greater than maxSpice",
    });
  }
}

const searchDishesQuerySchema = z
  .object({
    restaurantId: z
      .string()
      .trim()
      .min(1)
      .max(10)
      .regex(/^[A-Za-z0-9_-]+$/, "restaurantId contains invalid characters")
      .optional(),
    city: z.string().trim().min(1).max(100).optional(),
    cuisine: z.string().trim().min(1).max(100).optional(),
    isOpen: booleanQueryParam.optional(),
    ...baseDishFilterShape,
  })
  .strict()
  .superRefine(validateDishRanges);

router.get("/", async (req, res) => {
  const parsed = searchDishesQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid dish query parameters",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "query",
        message: issue.message,
      })),
    });
    return;
  }

  const {
    restaurantId,
    city,
    cuisine,
    isOpen,
    q,
    search,
    vegType,
    jainFriendly,
    minPrice,
    maxPrice,
    spiceLevel,
    minSpice,
    maxSpice,
    minRating,
    maxPrepMinutes,
    containsAllergen,
    excludeAllergen,
    includeUnknownAllergens,
    sortBy,
    sortOrder,
    page,
    limit,
  } = parsed.data;

  const effectiveSearch = q ?? search;

  try {
    const result = await searchDishes({
      restaurantId,
      city,
      cuisine,
      isOpen,
      q: effectiveSearch,
      vegType,
      jainFriendly,
      minPrice,
      maxPrice,
      spiceLevel,
      minSpice,
      maxSpice,
      minRating,
      maxPrepMinutes,
      containsAllergens: containsAllergen,
      excludeAllergens: excludeAllergen,
      includeUnknownAllergens,
      sortBy,
      sortOrder,
      page,
      limit,
    });

    const allergenSafetyNote =
      result.metadataSummary.missingAllergenDishes > 0
        ? "Dishes with allergenMetadataStatus='MISSING' have empty allergen arrays, which does NOT prove they are allergen-free."
        : undefined;

    res.json({
      success: true,
      count: result.count,
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
      hasMore: result.hasMore,
      metadataSummary: result.metadataSummary,
      ...(allergenSafetyNote ? { allergenSafetyNote } : {}),
      filters: {
        ...(restaurantId !== undefined ? { restaurantId: restaurantId.toUpperCase() } : {}),
        ...(city !== undefined ? { city } : {}),
        ...(cuisine !== undefined ? { cuisine } : {}),
        ...(isOpen !== undefined ? { isOpen } : {}),
        ...(effectiveSearch !== undefined ? { q: effectiveSearch } : {}),
        ...(vegType !== undefined ? { vegType } : {}),
        ...(jainFriendly !== undefined ? { jainFriendly } : {}),
        ...(minPrice !== undefined ? { minPrice } : {}),
        ...(maxPrice !== undefined ? { maxPrice } : {}),
        ...(spiceLevel !== undefined ? { spiceLevel } : {}),
        ...(minSpice !== undefined ? { minSpice } : {}),
        ...(maxSpice !== undefined ? { maxSpice } : {}),
        ...(minRating !== undefined ? { minRating } : {}),
        ...(maxPrepMinutes !== undefined ? { maxPrepMinutes } : {}),
        ...(containsAllergen !== undefined ? { containsAllergen } : {}),
        ...(excludeAllergen !== undefined ? { excludeAllergen } : {}),
        ...(includeUnknownAllergens !== undefined ? { includeUnknownAllergens } : {}),
        sortBy: sortBy ?? "id",
        sortOrder: sortOrder ?? (sortBy === "rating" ? "desc" : "asc"),
      },
      dishes: result.dishes,
    });
  } catch (error) {
    console.error("Dish search failed:", error);

    res.status(500).json({
      success: false,
      error: "INTERNAL_ERROR",
      message: "Failed to retrieve dishes",
    });
  }
});

router.get("/:id", async (req, res) => {
  const parsed = dishIdParamSchema.safeParse(req.params);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid dish ID",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "id",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const dish = await getDishById(parsed.data.id);

    if (!dish) {
      res.status(404).json({
        success: false,
        error: "NOT_FOUND",
        message: `Dish '${parsed.data.id}' not found`,
      });
      return;
    }

    res.json({
      success: true,
      dish,
      ...(dish.allergenMetadataStatus === "MISSING"
        ? {
            allergenSafetyNote:
              "Empty allergen list does NOT prove this dish is allergen-free.",
          }
        : {}),
    });
  } catch (error) {
    console.error("Dish lookup failed:", error);

    res.status(500).json({
      success: false,
      error: "INTERNAL_ERROR",
      message: "Failed to retrieve dish",
    });
  }
});

export default router;
