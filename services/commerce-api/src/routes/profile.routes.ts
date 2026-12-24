import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  getProfileByUserId,
  updateProfileByUserId,
} from "../services/profile.service.js";
import { AppError } from "../utils/errors.js";
import { allergensArraySchema, dietSchema } from "./auth.routes.js";

const router = Router();

router.use(requireAuth);

const updateProfileSchema = z
  .object({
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
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one profile field must be provided for update",
  });

router.get("/", async (req, res) => {
  try {
    const result = await getProfileByUserId(req.auth!.id);

    res.json({
      success: true,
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

    console.error("Profile fetch failed:", error);
    res.status(500).json({
      success: false,
      error: "INTERNAL_ERROR",
      message: "Failed to retrieve profile",
    });
  }
});

async function handleUpdateProfile(req: Request, res: Response) {
  const parsed = updateProfileSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid profile update payload",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const profile = await updateProfileByUserId(req.auth!.id, parsed.data);

    res.json({
      success: true,
      profile,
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

    console.error("Profile update failed:", error);
    res.status(500).json({
      success: false,
      error: "INTERNAL_ERROR",
      message: "Failed to update profile",
    });
  }
}

router.patch("/", handleUpdateProfile);
router.put("/", handleUpdateProfile);

export default router;
