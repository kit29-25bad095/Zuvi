import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  createRateLimiter,
  getSafeClientIp,
} from "../middleware/rate-limit.middleware.js";
import {
  getAuthenticatedAccount,
  loginUser,
  signupUser,
} from "../services/auth.service.js";
import { AppError } from "../utils/errors.js";

const router = Router();

const authRateLimiter = createRateLimiter({
  name: "auth",
  windowMs: 60_000,
  maxRequests: 30,
  keyGenerator: (req) => `ip:${getSafeClientIp(req)}`,
});

export const dietSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.enum(["veg", "jain", "eggetarian", "nonveg"]));

export const allergensArraySchema = z
  .array(
    z
      .string()
      .trim()
      .toLowerCase()
      .min(1, "Allergen entry cannot be empty")
      .max(50, "Allergen entry is too long")
      .regex(/^[a-z_]+$/, "Allergens must contain only letters and underscores"),
  )
  .max(25, "Too many allergens specified");

const signupSchema = z
  .object({
    email: z.string().trim().email("A valid email address is required").max(255),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(128, "Password is too long"),
    fullName: z.string().trim().max(255).optional(),
    diet: dietSchema.optional(),
    allergens: allergensArraySchema.optional(),
    defaultBudget: z
      .number()
      .int("defaultBudget must be an integer")
      .positive("defaultBudget must be positive")
      .max(1000000)
      .nullable()
      .optional(),
  })
  .strict();

const loginSchema = z
  .object({
    email: z.string().trim().email("A valid email address is required").max(255),
    password: z.string().min(1, "Password is required").max(128),
  })
  .strict();

router.post("/signup", authRateLimiter, async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid signup payload",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await signupUser(parsed.data);

    res.status(201).json({
      success: true,
      token: result.token,
      expiresIn: result.expiresIn,
      user: result.user,
      profile: result.profile,
    });
  } catch (error) {
    if (error instanceof AppError) {
      res.status(error.statusCode).json({
        success: false,
        error: error.code,
        message: error.message,
      });
      return;
    }

    console.error("Signup failed:", error);
    res.status(500).json({
      success: false,
      error: "INTERNAL_ERROR",
      message: "Failed to create account",
    });
  }
});

router.post("/login", authRateLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid login payload",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await loginUser(parsed.data);

    res.json({
      success: true,
      token: result.token,
      expiresIn: result.expiresIn,
      user: result.user,
      profile: result.profile,
    });
  } catch (error) {
    if (error instanceof AppError) {
      res.status(error.statusCode).json({
        success: false,
        error: error.code,
        message: error.message,
      });
      return;
    }

    console.error("Login failed:", error);
    res.status(500).json({
      success: false,
      error: "INTERNAL_ERROR",
      message: "Failed to log in",
    });
  }
});

router.get("/me", requireAuth, async (req, res) => {
  try {
    const account = await getAuthenticatedAccount(req.auth!.id);

    res.json({
      success: true,
      user: account.user,
      profile: account.profile,
    });
  } catch (error) {
    if (error instanceof AppError) {
      res.status(error.statusCode).json({
        success: false,
        error: error.code,
        message: error.message,
      });
      return;
    }

    console.error("Auth /me lookup failed:", error);
    res.status(500).json({
      success: false,
      error: "INTERNAL_ERROR",
      message: "Failed to retrieve authenticated account",
    });
  }
});

export default router;
