import { Router, type Response } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  evaluateCartAssurance,
  getCurrentCartAssurance,
  getPassportByIdForUser,
} from "../services/assurance.service.js";
import { AppError } from "../utils/errors.js";
import { allergensArraySchema, dietSchema } from "./auth.routes.js";

const router = Router();

router.use(requireAuth);

export const constraintOptionsSchema = z
  .object({
    diet: dietSchema.optional(),
    addAllergens: allergensArraySchema.optional(),
    jainRequired: z.boolean().optional(),
    maxBudget: z
      .number()
      .int("maxBudget must be an integer")
      .positive("maxBudget must be positive")
      .max(1000000)
      .nullable()
      .optional(),
    maxDeliveryMinutes: z
      .number()
      .int("maxDeliveryMinutes must be an integer")
      .positive("maxDeliveryMinutes must be positive")
      .max(240)
      .nullable()
      .optional(),
    preferredCuisines: z.array(z.string().trim().min(1).max(100)).max(10).optional(),
    cuisinePriority: z.enum(["hard", "soft"]).optional(),
    spicePreference: z
      .object({
        min: z.number().int().min(0).max(5).optional(),
        max: z.number().int().min(0).max(5).optional(),
        priority: z.enum(["hard", "soft"]).optional(),
      })
      .strict()
      .nullable()
      .optional(),
    addRestrictions: z
      .array(
        z
          .object({
            type: z.enum([
              "exclude_dish_keyword",
              "exclude_ingredient",
              "exclude_cuisine",
              "custom",
            ]),
            value: z.string().trim().min(1).max(100),
            priority: z.enum(["hard", "soft"]).optional(),
          })
          .strict(),
      )
      .max(20)
      .optional(),
  })
  .strict();

const evaluateRequestSchema = z
  .object({
    addressId: z.string().uuid("Invalid addressId format").optional(),
    constraints: constraintOptionsSchema.optional(),
  })
  .strict();

const passportIdParamSchema = z.object({
  passportId: z
    .string()
    .trim()
    .min(1, "passportId is required")
    .max(64, "passportId is too long")
    .regex(/^[A-Za-z0-9_-]+$/, "passportId contains invalid characters"),
});

function handleAssuranceError(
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

// POST /api/assurance/evaluate
router.post("/evaluate", async (req, res) => {
  const parsed = evaluateRequestSchema.safeParse(req.body ?? {});

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid assurance evaluation request",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await evaluateCartAssurance(req.auth!.id, {
      addressId: parsed.data.addressId,
      constraints: parsed.data.constraints,
      persist: true,
    });

    res.json({
      success: true,
      overallStatus: result.report.overallStatus,
      canConfirm: result.report.canConfirm,
      passportId: result.passport.passportId,
      passport: result.passport,
      conflicts: result.ledger.conflicts,
    });
  } catch (error) {
    handleAssuranceError(res, error, "Failed to evaluate order assurance");
  }
});

// GET /api/assurance/current
router.get("/current", async (req, res) => {
  try {
    const current = await getCurrentCartAssurance(req.auth!.id);

    res.json({
      success: true,
      current,
    });
  } catch (error) {
    handleAssuranceError(
      res,
      error,
      "Failed to retrieve current assurance result",
    );
  }
});

// GET /api/assurance/passports/:passportId
router.get("/passports/:passportId", async (req, res) => {
  const parsed = passportIdParamSchema.safeParse(req.params);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid passport ID",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "passportId",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await getPassportByIdForUser(
      req.auth!.id,
      parsed.data.passportId,
    );

    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    handleAssuranceError(
      res,
      error,
      "Failed to retrieve Order Assurance Passport",
    );
  }
});

export default router;
