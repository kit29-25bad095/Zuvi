import { Router } from "express";
import { z } from "zod";
import {
  getRestaurantById,
  listRestaurants,
} from "../services/restaurant.service.js";

const router = Router();

const booleanQueryParam = z
  .enum(["true", "false"])
  .transform((value) => value === "true");

const finiteNumberString = (min: number, max: number, label: string) =>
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

const intRangeString = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, `${label} must be a positive integer`)
    .transform((val) => Number.parseInt(val, 10))
    .refine((num) => num >= min && num <= max, {
      message: `${label} must be between ${min} and ${max}`,
    });

const listRestaurantsQuerySchema = z
  .object({
    city: z.string().trim().min(1).max(100).optional(),
    cuisine: z.string().trim().min(1).max(100).optional(),
    q: z.string().trim().min(1).max(100).optional(),
    search: z.string().trim().min(1).max(100).optional(),
    minRating: finiteNumberString(0, 5, "minRating").optional(),
    isOpen: booleanQueryParam.optional(),
    priceBand: intRangeString(1, 4, "priceBand").optional(),
    maxPriceBand: intRangeString(1, 4, "maxPriceBand").optional(),
    sortBy: z.enum(["id", "name", "rating", "priceBand"]).optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
    page: intRangeString(1, 1000, "page").optional(),
    limit: intRangeString(1, 120, "limit").optional(),
  })
  .strict();

const restaurantIdParamSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1, "Restaurant ID is required")
    .max(10, "Restaurant ID is too long")
    .regex(/^[A-Za-z0-9_-]+$/, "Restaurant ID contains invalid characters"),
});

router.get("/", async (req, res) => {
  const parsed = listRestaurantsQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid restaurant query parameters",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "query",
        message: issue.message,
      })),
    });
    return;
  }

  const {
    city,
    cuisine,
    q,
    search,
    minRating,
    isOpen,
    priceBand,
    maxPriceBand,
    sortBy,
    sortOrder,
    page,
    limit,
  } = parsed.data;

  const effectiveSearch = q ?? search;

  try {
    const result = await listRestaurants({
      city,
      cuisine,
      q: effectiveSearch,
      minRating,
      isOpen,
      priceBand,
      maxPriceBand,
      sortBy,
      sortOrder,
      page,
      limit,
    });

    res.json({
      success: true,
      count: result.count,
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
      hasMore: result.hasMore,
      filters: {
        ...(city !== undefined ? { city } : {}),
        ...(cuisine !== undefined ? { cuisine } : {}),
        ...(effectiveSearch !== undefined ? { q: effectiveSearch } : {}),
        ...(minRating !== undefined ? { minRating } : {}),
        ...(isOpen !== undefined ? { isOpen } : {}),
        ...(priceBand !== undefined ? { priceBand } : {}),
        ...(maxPriceBand !== undefined ? { maxPriceBand } : {}),
        sortBy: sortBy ?? "id",
        sortOrder: sortOrder ?? (sortBy === "rating" ? "desc" : "asc"),
      },
      restaurants: result.restaurants,
    });
  } catch (error) {
    console.error("Restaurant search failed:", error);

    res.status(500).json({
      success: false,
      error: "INTERNAL_ERROR",
      message: "Failed to retrieve restaurants",
    });
  }
});

router.get("/:id", async (req, res) => {
  const parsed = restaurantIdParamSchema.safeParse(req.params);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid restaurant ID",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "id",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const restaurant = await getRestaurantById(parsed.data.id);

    if (!restaurant) {
      res.status(404).json({
        success: false,
        error: "NOT_FOUND",
        message: `Restaurant '${parsed.data.id}' not found`,
      });
      return;
    }

    res.json({
      success: true,
      restaurant,
    });
  } catch (error) {
    console.error("Restaurant lookup failed:", error);

    res.status(500).json({
      success: false,
      error: "INTERNAL_ERROR",
      message: "Failed to retrieve restaurant",
    });
  }
});

export default router;
