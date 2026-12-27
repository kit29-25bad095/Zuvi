import { Router, type Response } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.middleware.js";
import { createRateLimiter } from "../middleware/rate-limit.middleware.js";
import {
  addItemToCart,
  clearActiveCart,
  getActiveCart,
  getCartSummary,
  removeCartItem,
  updateCartItemQuantity,
} from "../services/cart.service.js";
import { AppError } from "../utils/errors.js";

const router = Router();

router.use(requireAuth);

const cartMutationRateLimiter = createRateLimiter({
  name: "cart-mutations",
  windowMs: 60_000,
  maxRequests: 60,
});

router.use((req, res, next) => {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    next();
    return;
  }
  cartMutationRateLimiter(req, res, next);
});

const quantitySchema = z
  .number({ message: "quantity must be a positive integer" })
  .int("quantity must be a whole integer")
  .min(1, "quantity must be at least 1")
  .max(99, "quantity cannot exceed 99");

const addCartItemSchema = z
  .object({
    dishId: z
      .string()
      .trim()
      .min(1, "dishId is required")
      .max(10, "dishId is too long")
      .regex(/^[A-Za-z0-9_-]+$/, "dishId contains invalid characters"),
    quantity: quantitySchema,
  })
  .strict();

const updateCartItemSchema = z
  .object({
    quantity: quantitySchema,
  })
  .strict();

const itemIdParamSchema = z.object({
  itemId: z.string().uuid("Invalid cart item ID format"),
});

function handleCartError(
  res: Response,
  error: unknown,
  fallbackMessage: string,
): void {
  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      success: false,
      error: error.code,
      message: error.message,
    });
    return;
  }

  console.error(fallbackMessage, error);
  res.status(500).json({
    success: false,
    error: "INTERNAL_ERROR",
    message: fallbackMessage,
  });
}

function getValidationErrorCode(issues: z.core.$ZodIssue[]): string {
  if (
    issues.length > 0 &&
    issues.every((issue) => issue.path[0] === "quantity")
  ) {
    return "INVALID_QUANTITY";
  }
  return "VALIDATION_ERROR";
}

router.get("/", async (req, res) => {
  try {
    const cart = await getActiveCart(req.auth!.id);

    res.json({
      success: true,
      cart,
    });
  } catch (error) {
    handleCartError(res, error, "Failed to retrieve cart");
  }
});

router.get("/summary", async (req, res) => {
  try {
    const summary = await getCartSummary(req.auth!.id);

    res.json({
      success: true,
      summary,
    });
  } catch (error) {
    handleCartError(res, error, "Failed to retrieve cart summary");
  }
});

router.post("/items", async (req, res) => {
  const parsed = addCartItemSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: getValidationErrorCode(parsed.error.issues),
      message: "Invalid cart item payload",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await addItemToCart(req.auth!.id, parsed.data);

    res.status(201).json({
      success: true,
      item: result.item,
      cart: result.cart,
    });
  } catch (error) {
    handleCartError(res, error, "Failed to add item to cart");
  }
});

router.patch("/items/:itemId", async (req, res) => {
  const paramParsed = itemIdParamSchema.safeParse(req.params);

  if (!paramParsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid cart item ID",
      details: paramParsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "itemId",
        message: issue.message,
      })),
    });
    return;
  }

  const bodyParsed = updateCartItemSchema.safeParse(req.body);

  if (!bodyParsed.success) {
    res.status(400).json({
      success: false,
      error: getValidationErrorCode(bodyParsed.error.issues),
      message: "Invalid cart item update payload",
      details: bodyParsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await updateCartItemQuantity(
      req.auth!.id,
      paramParsed.data.itemId,
      bodyParsed.data.quantity,
    );

    res.json({
      success: true,
      item: result.item,
      cart: result.cart,
    });
  } catch (error) {
    handleCartError(res, error, "Failed to update cart item");
  }
});

router.delete("/items/:itemId", async (req, res) => {
  const paramParsed = itemIdParamSchema.safeParse(req.params);

  if (!paramParsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid cart item ID",
      details: paramParsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "itemId",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await removeCartItem(req.auth!.id, paramParsed.data.itemId);

    res.json({
      success: true,
      deletedItemId: result.deletedItemId,
      cart: result.cart,
    });
  } catch (error) {
    handleCartError(res, error, "Failed to remove cart item");
  }
});

router.delete("/", async (req, res) => {
  try {
    const result = await clearActiveCart(req.auth!.id);

    res.json({
      success: true,
      clearedItemsCount: result.clearedItemsCount,
      cart: result.cart,
    });
  } catch (error) {
    handleCartError(res, error, "Failed to clear cart");
  }
});

export default router;
