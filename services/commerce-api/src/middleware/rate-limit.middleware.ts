import type { NextFunction, Request, RequestHandler, Response } from "express";

export interface RateLimiterOptions {
  readonly name: string;
  readonly windowMs: number;
  readonly maxRequests: number;
  readonly maxTrackedKeys?: number;
  readonly keyGenerator?: (req: Request) => string;
  readonly now?: () => number;
}

const DEFAULT_MAX_TRACKED_KEYS = 5_000;

/**
 * Resolves a safe client identifier without trusting spoofable X-Forwarded-For headers.
 * - When Express `trust proxy` is disabled (default: false), uses socket.remoteAddress directly.
 * - When `trust proxy` is explicitly configured (e.g. hop count `1` or `loopback`),
 *   uses Express-computed `req.ip` strictly bounded by that trusted proxy setting.
 */
export function getSafeClientIp(req: Request): string {
  const trustProxy = req.app?.get?.("trust proxy");
  if (trustProxy && trustProxy !== false) {
    const trustedIp = req.ip?.trim();
    if (trustedIp) {
      return trustedIp;
    }
  }
  const socketAddr = req.socket?.remoteAddress?.trim();
  return socketAddr || req.ip?.trim() || "unknown";
}

export function getUserOrIpKey(req: Request): string {
  const authUserId = req.auth?.id?.trim();
  if (authUserId) {
    return `user:${authUserId}`;
  }
  return `ip:${getSafeClientIp(req)}`;
}

/**
 * Bounded sliding-window in-memory rate limiter.
 * Zero external dependencies; safe for single-instance deployments.
 */
export function createRateLimiter(options: RateLimiterOptions): RequestHandler {
  const buckets = new Map<string, number[]>();
  const maxKeys = options.maxTrackedKeys ?? DEFAULT_MAX_TRACKED_KEYS;
  const keyFn = options.keyGenerator ?? getUserOrIpKey;
  const nowFn = options.now ?? Date.now;

  function pruneExpired(nowMs: number): void {
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((ts) => nowMs - ts < options.windowMs);
      if (fresh.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, fresh);
      }
    }

    if (buckets.size > maxKeys) {
      const overflow = buckets.size - maxKeys;
      let removed = 0;
      for (const key of buckets.keys()) {
        buckets.delete(key);
        removed += 1;
        if (removed >= overflow) break;
      }
    }
  }

  return (req: Request, res: Response, next: NextFunction): void => {
    const nowMs = nowFn();
    pruneExpired(nowMs);

    const key = `${options.name}:${keyFn(req)}`;
    const timestamps = buckets.get(key) ?? [];

    if (timestamps.length >= options.maxRequests) {
      const oldest = timestamps[0] ?? nowMs;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((options.windowMs - (nowMs - oldest)) / 1000)
      );
      res.setHeader("Retry-After", String(retryAfterSeconds));
      res.status(429).json({
        success: false,
        error: "RATE_LIMITED",
        message: `Too many requests. Please wait ${retryAfterSeconds} seconds and try again.`,
        retryAfterSeconds,
      });
      return;
    }

    timestamps.push(nowMs);
    buckets.set(key, timestamps);
    next();
  };
}
