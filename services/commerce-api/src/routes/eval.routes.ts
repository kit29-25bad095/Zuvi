import { Router } from "express";
import { createEvalUserAndToken } from "../services/auth.service.js";
import {
  createRateLimiter,
  getSafeClientIp,
} from "../middleware/rate-limit.middleware.js";
import { parseEvalTokenRequest } from "../utils/eval-request.js";

const router = Router();

const evalRateLimiter = createRateLimiter({
  name: "eval-token",
  windowMs: 60_000,
  maxRequests: 10,
  keyGenerator: (req) => `ip:${getSafeClientIp(req)}`,
});

router.post("/token", evalRateLimiter, async (req, res) => {
  const parsed = parseEvalTokenRequest(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid evaluation token request",
      details: parsed.details,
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
