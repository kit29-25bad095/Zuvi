import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  addLedgerRestriction,
  getOrCreatePersistentLedger,
  removeLedgerRestriction,
  resolveLedgerConflicts,
  updatePersistentLedger,
} from "../services/constraint-ledger.service.js";
import { AppError } from "../utils/errors.js";
import { allergensArraySchema, dietSchema } from "./auth.routes.js";

const router = Router();

router.use(requireAuth);

const restrictionTypeSchema = z.enum([
  "exclude_dish_keyword",
  "exclude_ingredient",
  "exclude_cuisine",
  "custom",
]);

const restrictionSchema = z
  .object({
    type: restrictionTypeSchema,
    value: z.string().trim().min(1, "value is required").max(100),
    priority: z.enum(["hard", "soft"]).optional(),
  })
  .strict();

const updateLedgerSchema = z
  .object({
    expectedVersion: z.number().int().positive().optional(),
    diet: dietSchema.optional(),
    addAllergens: allergensArraySchema.optional(),
    removeAllergens: allergensArraySchema.optional(),
    jainRequired: z.boolean().optional(),
    maxDeliveryMinutes: z
      .number()
      .int("maxDeliveryMinutes must be an integer")
      .positive("maxDeliveryMinutes must be positive")
      .max(240)
      .nullable()
      .optional(),
    preferredCuisines: z
      .array(z.string().trim().min(1).max(100))
      .max(10)
      .optional(),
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
    addRestrictions: z.array(restrictionSchema).max(20).optional(),
    removeRestrictionIds: z.array(z.string().trim().min(1).max(64)).max(20).optional(),
    explicitSafetyOverride: z.boolean().optional(),
  })
  .strict();

const addRestrictionRequestSchema = z
  .object({
    type: restrictionTypeSchema,
    value: z.string().trim().min(1, "value is required").max(100),
    priority: z.enum(["hard", "soft"]).optional(),
    expectedVersion: z.number().int().positive().optional(),
  })
  .strict();

const restrictionIdParamSchema = z.object({
  restrictionId: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/, "Invalid restriction ID"),
});

const resolveConflictsSchema = z
  .object({
    expectedVersion: z.number().int().positive().optional(),
  })
  .strict();

function handleLedgerError(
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

// GET /api/constraints
router.get("/", async (req, res) => {
  try {
    const ledger = await getOrCreatePersistentLedger(req.auth!.id);

    res.json({
      success: true,
      ledgerVersion: ledger.ledgerVersion ?? 1,
      ledger,
    });
  } catch (error) {
    handleLedgerError(res, error, "Failed to retrieve constraint ledger");
  }
});

// PATCH & PUT /api/constraints
async function handleUpdateLedger(req: Request, res: Response) {
  const parsed = updateLedgerSchema.safeParse(req.body ?? {});

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid constraint ledger update payload",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message,
      })),
    });
    return;
  }

  const { expectedVersion, ...mergeInput } = parsed.data;

  try {
    const result = await updatePersistentLedger(req.auth!.id, mergeInput, {
      expectedVersion,
    });

    res.json({
      success: true,
      previousVersion: result.previousVersion,
      ledgerVersion: result.version,
      conflictsAdded: result.conflictsAdded,
      ledger: result.ledger,
    });
  } catch (error) {
    handleLedgerError(res, error, "Failed to update constraint ledger");
  }
}

router.patch("/", handleUpdateLedger);
router.put("/", handleUpdateLedger);

// POST /api/constraints/restrictions
router.post("/restrictions", async (req, res) => {
  const parsed = addRestrictionRequestSchema.safeParse(req.body ?? {});

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid restriction payload",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message,
      })),
    });
    return;
  }

  const { expectedVersion, ...restriction } = parsed.data;

  try {
    const result = await addLedgerRestriction(req.auth!.id, restriction, {
      expectedVersion,
    });

    res.status(201).json({
      success: true,
      ledgerVersion: result.version,
      ledger: result.ledger,
    });
  } catch (error) {
    handleLedgerError(res, error, "Failed to add restriction");
  }
});

const deleteRestrictionQuerySchema = z.object({
  explicitSafetyOverride: z.enum(["true", "false"]).optional(),
  expectedVersion: z
    .string()
    .trim()
    .regex(/^[1-9]\d*$/, "expectedVersion must be a positive integer")
    .transform((val) => Number.parseInt(val, 10))
    .refine((n) => Number.isSafeInteger(n) && n > 0, {
      message: "expectedVersion must be a valid positive integer",
    })
    .optional(),
});

// DELETE /api/constraints/restrictions/:restrictionId
router.delete("/restrictions/:restrictionId", async (req, res) => {
  const paramParsed = restrictionIdParamSchema.safeParse(req.params);

  if (!paramParsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid restriction ID",
    });
    return;
  }

  const queryParsed = deleteRestrictionQuerySchema.safeParse(req.query);

  if (!queryParsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid restriction delete query parameters",
      details: queryParsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "query",
        message: issue.message,
      })),
    });
    return;
  }

  const explicitSafetyOverride =
    queryParsed.data.explicitSafetyOverride === "true";
  const expectedVersion = queryParsed.data.expectedVersion;

  try {
    const result = await removeLedgerRestriction(
      req.auth!.id,
      paramParsed.data.restrictionId,
      { expectedVersion, explicitSafetyOverride },
    );

    res.json({
      success: true,
      removedRestrictionId: paramParsed.data.restrictionId,
      ledgerVersion: result.version,
      ledger: result.ledger,
    });
  } catch (error) {
    handleLedgerError(res, error, "Failed to remove restriction");
  }
});

// POST /api/constraints/conflicts/resolve
router.post("/conflicts/resolve", async (req, res) => {
  const parsed = resolveConflictsSchema.safeParse(req.body ?? {});

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid conflict resolution payload",
    });
    return;
  }

  try {
    const result = await resolveLedgerConflicts(req.auth!.id, {
      expectedVersion: parsed.data.expectedVersion,
    });

    res.json({
      success: true,
      previousVersion: result.previousVersion,
      ledgerVersion: result.version,
      ledger: result.ledger,
    });
  } catch (error) {
    handleLedgerError(res, error, "Failed to resolve constraint conflicts");
  }
});

export default router;
