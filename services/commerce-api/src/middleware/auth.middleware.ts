import type { NextFunction, Request, Response } from "express";
import { db, eq, users } from "@zuvi/database";
import { TokenError, verifyAccessToken } from "../utils/token.js";

function extractBearerToken(headerValue: string | undefined): string | null {
  if (!headerValue) {
    return null;
  }

  const parts = headerValue.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer" || !parts[1]) {
    return null;
  }

  return parts[1];
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = extractBearerToken(req.headers.authorization);

  if (!token) {
    res.status(401).json({
      success: false,
      error: "AUTH_MISSING_TOKEN",
      message: "Authorization Bearer token is required",
    });
    return;
  }

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (error) {
    if (error instanceof TokenError) {
      res.status(401).json({
        success: false,
        error:
          error.code === "EXPIRED_TOKEN"
            ? "AUTH_TOKEN_EXPIRED"
            : "AUTH_INVALID_TOKEN",
        message: error.message,
      });
      return;
    }

    res.status(401).json({
      success: false,
      error: "AUTH_INVALID_TOKEN",
      message: "Invalid bearer token",
    });
    return;
  }

  try {
    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
      })
      .from(users)
      .where(eq(users.id, payload.sub))
      .limit(1);

    if (!user) {
      res.status(401).json({
        success: false,
        error: "AUTH_USER_NOT_FOUND",
        message: "Authenticated user no longer exists",
      });
      return;
    }

    req.auth = {
      id: user.id,
      email: user.email,
    };
    next();
  } catch (error) {
    console.error("Auth user lookup failed:", error);
    res.status(500).json({
      success: false,
      error: "INTERNAL_ERROR",
      message: "Failed to verify authenticated user",
    });
  }
}
