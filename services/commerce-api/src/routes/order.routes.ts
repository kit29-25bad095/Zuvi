import { Router, type Response } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.middleware.js";
import { createRateLimiter } from "../middleware/rate-limit.middleware.js";
import {
  confirmOrder,
  createOrderPreview,
  getOrderByIdForUser,
  getOrderPreviewById,
  listOrdersForUser,
} from "../services/order.service.js";
import {
  cancelOrder,
  getOrderStatus,
  simulateAdvanceOrderStatus,
  trackOrder,
} from "../services/tracking.service.js";
import { constraintOptionsSchema } from "./assurance.routes.js";
import { AppError } from "../utils/errors.js";

const router = Router();

router.use(requireAuth);

const orderMutationRateLimiter = createRateLimiter({
  name: "order-mutations",
  windowMs: 60_000,
  maxRequests: 30,
});

router.use((req, res, next) => {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    next();
    return;
  }
  orderMutationRateLimiter(req, res, next);
});

const orderStatusFilterSchema = z
  .string()
  .trim()
  .toUpperCase()
  .pipe(
    z.enum([
      "PLACED",
      "ACCEPTED",
      "PREPARING",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
      "CANCELLED",
    ]),
  );

const createPreviewSchema = z
  .object({
    addressId: z.string().uuid("Invalid addressId format").optional(),
    constraints: constraintOptionsSchema.optional(),
  })
  .strict();

const confirmOrderSchema = z
  .object({
    confirmationId: z
      .string({ message: "confirmationId is required" })
      .trim()
      .min(1, "confirmationId is required")
      .max(128, "confirmationId is too long"),
    extraConfirmed: z.boolean().optional(),
  })
  .strict();

const uuidParamSchema = z.object({
  id: z.string().uuid("Invalid preview ID format"),
});

const orderIdParamSchema = z.object({
  orderId: z.string().uuid("Invalid order ID format"),
});

const listOrdersQuerySchema = z
  .object({
    status: orderStatusFilterSchema.optional(),
    page: z
      .string()
      .trim()
      .regex(/^\d+$/, "page must be a positive integer")
      .transform((val) => Number.parseInt(val, 10))
      .refine((n) => n >= 1 && n <= 1000, "page must be between 1 and 1000")
      .optional(),
    limit: z
      .string()
      .trim()
      .regex(/^\d+$/, "limit must be a positive integer")
      .transform((val) => Number.parseInt(val, 10))
      .refine((n) => n >= 1 && n <= 100, "limit must be between 1 and 100")
      .optional(),
  })
  .strict();

function handleOrderError(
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

// POST /api/orders/preview
router.post("/preview", async (req, res) => {
  const parsed = createPreviewSchema.safeParse(req.body ?? {});

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid order preview request",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const preview = await createOrderPreview(req.auth!.id, parsed.data);

    res.status(201).json({
      success: true,
      preview,
    });
  } catch (error) {
    handleOrderError(res, error, "Failed to create order preview");
  }
});

// GET /api/orders/preview/:id
router.get("/preview/:id", async (req, res) => {
  const parsed = uuidParamSchema.safeParse(req.params);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid preview ID",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "id",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const preview = await getOrderPreviewById(req.auth!.id, parsed.data.id);

    res.json({
      success: true,
      preview,
    });
  } catch (error) {
    handleOrderError(res, error, "Failed to retrieve order preview");
  }
});

// POST /api/orders/confirm
router.post("/confirm", async (req, res) => {
  const body = req.body ?? {};
  const parsed = confirmOrderSchema.safeParse(body);

  if (!parsed.success) {
    const missingConfirm =
      typeof body === "object" &&
      body !== null &&
      (!("confirmationId" in body) ||
        body.confirmationId === undefined ||
        body.confirmationId === null ||
        (typeof body.confirmationId === "string" &&
          body.confirmationId.trim() === ""));

    res.status(400).json({
      success: false,
      error: missingConfirm ? "CONFIRMATION_REQUIRED" : "VALIDATION_ERROR",
      message: missingConfirm
        ? "confirmationId is required to place an order"
        : "Invalid order confirmation request",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await confirmOrder(req.auth!.id, parsed.data.confirmationId, {
      extraConfirmed: parsed.data.extraConfirmed,
    });

    res.status(201).json({
      success: true,
      order: result.order,
      previewId: result.previewId,
      confirmationId: result.confirmationId,
      simulationNote: result.simulationNote,
    });
  } catch (error) {
    handleOrderError(res, error, "Failed to confirm order");
  }
});

// GET /api/orders
router.get("/", async (req, res) => {
  const parsed = listOrdersQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid order list query parameters",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "query",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await listOrdersForUser(req.auth!.id, {
      page: parsed.data.page ?? 1,
      limit: parsed.data.limit ?? 20,
      status: parsed.data.status,
    });

    res.json({
      success: true,
      count: result.count,
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
      hasMore: result.hasMore,
      ...(parsed.data.status ? { filters: { status: parsed.data.status } } : {}),
      orders: result.orders,
    });
  } catch (error) {
    handleOrderError(res, error, "Failed to retrieve orders");
  }
});

// GET /api/orders/:orderId/track
router.get("/:orderId/track", async (req, res) => {
  const parsed = orderIdParamSchema.safeParse(req.params);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid order ID",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "orderId",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await trackOrder(req.auth!.id, parsed.data.orderId);

    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    handleOrderError(res, error, "Failed to track order");
  }
});

// GET /api/orders/:orderId/status
router.get("/:orderId/status", async (req, res) => {
  const parsed = orderIdParamSchema.safeParse(req.params);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid order ID",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "orderId",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await getOrderStatus(req.auth!.id, parsed.data.orderId);

    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    handleOrderError(res, error, "Failed to retrieve order status");
  }
});

// POST /api/orders/:orderId/simulate-next (controlled prototype simulation)
router.post("/:orderId/simulate-next", async (req, res) => {
  const parsed = orderIdParamSchema.safeParse(req.params);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid order ID",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "orderId",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await simulateAdvanceOrderStatus(
      req.auth!.id,
      parsed.data.orderId,
    );

    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    handleOrderError(res, error, "Failed to advance order status");
  }
});

// POST /api/orders/:orderId/cancel
router.post("/:orderId/cancel", async (req, res) => {
  const parsed = orderIdParamSchema.safeParse(req.params);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid order ID",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "orderId",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await cancelOrder(req.auth!.id, parsed.data.orderId);

    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    handleOrderError(res, error, "Failed to cancel order");
  }
});

// GET /api/orders/:orderId
router.get("/:orderId", async (req, res) => {
  const parsed = orderIdParamSchema.safeParse(req.params);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid order ID",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "orderId",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const order = await getOrderByIdForUser(req.auth!.id, parsed.data.orderId);

    res.json({
      success: true,
      order,
    });
  } catch (error) {
    handleOrderError(res, error, "Failed to retrieve order");
  }
});

export default router;
