import { Router } from "express";
import { z } from "zod";
import { getRestaurantMenu } from "../services/menu.service.js";
import {
  baseDishFilterShape,
  validateDishRanges,
} from "./dish.routes.js";

const router = Router();

const restaurantIdParamSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1, "Restaurant ID is required")
    .max(10, "Restaurant ID is too long")
    .regex(/^[A-Za-z0-9_-]+$/, "Restaurant ID contains invalid characters"),
});

const menuQuerySchema = z
  .object(baseDishFilterShape)
  .strict()
  .superRefine(validateDishRanges);

router.get("/:id/menu", async (req, res) => {
  const paramParsed = restaurantIdParamSchema.safeParse(req.params);

  if (!paramParsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid restaurant ID",
      details: paramParsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "id",
        message: issue.message,
      })),
    });
    return;
  }

  const queryParsed = menuQuerySchema.safeParse(req.query);

  if (!queryParsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid menu query parameters",
      details: queryParsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "query",
        message: issue.message,
      })),
    });
    return;
  }

  const {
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
  } = queryParsed.data;

  const effectiveSearch = q ?? search;

  try {
    const result = await getRestaurantMenu(paramParsed.data.id, {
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

    if (!result) {
      res.status(404).json({
        success: false,
        error: "NOT_FOUND",
        message: `Restaurant '${paramParsed.data.id}' not found`,
      });
      return;
    }

    const allergenSafetyNote =
      result.metadataSummary.missingAllergenDishes > 0
        ? "Dishes with allergenMetadataStatus='MISSING' have empty allergen arrays, which does NOT prove they are allergen-free."
        : undefined;

    res.json({
      success: true,
      restaurant: result.restaurant,
      count: result.count,
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
      hasMore: result.hasMore,
      metadataSummary: result.metadataSummary,
      ...(allergenSafetyNote ? { allergenSafetyNote } : {}),
      filters: {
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
    console.error("Menu lookup failed:", error);

    res.status(500).json({
      success: false,
      error: "INTERNAL_ERROR",
      message: "Failed to retrieve restaurant menu",
    });
  }
});

export default router;
