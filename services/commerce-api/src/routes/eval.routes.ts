import { Router } from "express";
import { z } from "zod";
import { createEvalUserAndToken } from "../services/auth.service.js";
import {
  createRateLimiter,
  getSafeClientIp,
} from "../middleware/rate-limit.middleware.js";
import { allergensArraySchema, dietSchema } from "./auth.routes.js";

const router = Router();

const evalRateLimiter = createRateLimiter({
  name: "eval-token",
  windowMs: 60_000,
  maxRequests: 10,
  keyGenerator: (req) => `ip:${getSafeClientIp(req)}`,
});

const evalTokenSchema = z
  .object({
    diet: dietSchema,
    allergens: allergensArraySchema.default([]),
    city: z.string().trim().min(1, "city is required").max(100),
    budget: z
      .number()
      .int("budget must be an integer")
      .positive("budget must be positive")
      .max(1000000)
      .nullable()
      .optional(),
  })
  .strict();

router.post("/token", evalRateLimiter, async (req, res) => {
  const parsed = evalTokenSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid evaluation token request",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const { token } = await createEvalUserAndToken(parsed.data);

    // Exact competition contract response.
    res.json({ token });
  } catch (error) {
    console.error("Eval token creation failed:", error);
    res.status(500).json({
      success: false,
      error: "INTERNAL_ERROR",
      message: "Failed to create evaluation token",
    });
  }
});

export default router;
