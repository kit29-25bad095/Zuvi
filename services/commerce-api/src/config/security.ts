import { timingSafeEqual } from "node:crypto";
import type { Request, Response, NextFunction, RequestHandler } from "express";

export type NodeEnv = "development" | "test" | "production";

export type TrustProxyConfig = boolean | number | string;

export interface CommerceSecurityConfig {
  readonly nodeEnv: NodeEnv;
  readonly isProduction: boolean;
  readonly allowedOrigins: readonly string[];
  readonly evalEndpointEnabled: boolean;
  readonly evalApiKey: string | undefined;
  readonly trustProxy: TrustProxyConfig;
}

const ALLOWED_TRUST_PROXY_PRESETS = new Set([
  "loopback",
  "linklocal",
  "uniquelocal",
]);

/**
 * Parses explicit Express trust proxy configuration.
 * - Defaults to false (never trust arbitrary forwarded IP headers).
 * - Rejects 'true' (allows unrestricted X-Forwarded-For spoofing).
 * - Accepts positive integer hop counts (e.g., 1 behind a single reverse proxy)
 *   or Express named presets ('loopback', 'linklocal', 'uniquelocal').
 */
export function parseTrustProxy(raw = process.env.TRUST_PROXY): TrustProxyConfig {
  const trimmed = raw?.trim().toLowerCase();
  if (!trimmed || trimmed === "false" || trimmed === "0") {
    return false;
  }
  if (trimmed === "true") {
    throw new Error(
      "TRUST_PROXY=true is disallowed because it trusts arbitrary X-Forwarded-For headers. Specify a hop count (e.g. 1) or preset (loopback, linklocal, uniquelocal)."
    );
  }
  if (/^\d+$/.test(trimmed)) {
    const hops = Number.parseInt(trimmed, 10);
    if (!Number.isInteger(hops) || hops < 1 || hops > 10) {
      throw new Error("TRUST_PROXY hop count must be an integer between 1 and 10.");
    }
    return hops;
  }
  if (ALLOWED_TRUST_PROXY_PRESETS.has(trimmed)) {
    return trimmed;
  }
  throw new Error(
    "Invalid TRUST_PROXY value. Expected false, a hop count (1..10), or one of: loopback, linklocal, uniquelocal."
  );
}

const DEFAULT_DEV_ORIGINS: readonly string[] = Object.freeze([
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);

const WEAK_SECRET_PATTERNS: ReadonlyArray<RegExp> = [
  /^(change[-_]?me|secret|default|password|test|dev|placeholder|your[_-]?secret)/i,
  /^(.)\1{7,}$/,
];

export function resolveNodeEnv(raw = process.env.NODE_ENV): NodeEnv {
  const value = raw?.trim().toLowerCase();
  if (value === "production") return "production";
  if (value === "test") return "test";
  return "development";
}

/**
 * Validates AUTH_TOKEN_SECRET strength without ever printing or returning its value.
 * Throws in production when missing, shorter than 32 characters, or trivially weak.
 */
export function validateAuthTokenSecret(
  env: NodeEnv = resolveNodeEnv(),
  rawSecret: string | undefined = process.env.AUTH_TOKEN_SECRET?.trim() ||
    process.env.JWT_SECRET?.trim()
): { readonly configured: boolean; readonly usingEphemeralDevFallback: boolean } {
  if (rawSecret && rawSecret.length > 0) {
    if (env === "production") {
      if (rawSecret.length < 32) {
        throw new Error("AUTH_TOKEN_SECRET must be at least 32 characters in production.");
      }
      if (WEAK_SECRET_PATTERNS.some((re) => re.test(rawSecret))) {
        throw new Error("AUTH_TOKEN_SECRET must not be a weak or placeholder value in production.");
      }
    }
    return { configured: true, usingEphemeralDevFallback: false };
  }

  if (env === "production") {
    throw new Error("AUTH_TOKEN_SECRET is required in production.");
  }

  return { configured: false, usingEphemeralDevFallback: true };
}

function parseSingleOrigin(rawEntry: string, isProduction: boolean): string {
  const trimmed = rawEntry.trim();
  if (!trimmed) {
    throw new Error("ALLOWED_ORIGINS contains an empty origin entry.");
  }
  if (trimmed === "*" || trimmed.includes("*")) {
    throw new Error("ALLOWED_ORIGINS must not contain wildcard entries.");
  }
  if (/[\u0000-\u0020\u007F]/.test(trimmed)) {
    throw new Error("ALLOWED_ORIGINS entries must not contain whitespace or control characters.");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("ALLOWED_ORIGINS contains an invalid URL.");
  }

  if (isProduction && parsed.protocol !== "https:") {
    throw new Error("ALLOWED_ORIGINS entries must use https:// in production.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("ALLOWED_ORIGINS entries must use http:// or https://.");
  }
  if (
    parsed.username !== "" ||
    parsed.password !== "" ||
    parsed.search !== "" ||
    parsed.hash !== "" ||
    (parsed.pathname !== "/" && parsed.pathname !== "")
  ) {
    throw new Error(
      "ALLOWED_ORIGINS entries must be bare origins without credentials, paths, query strings, or fragments."
    );
  }

  return parsed.origin.toLowerCase();
}

export function parseAllowedOrigins(
  rawValue: string | undefined = process.env.ALLOWED_ORIGINS,
  env: NodeEnv = resolveNodeEnv()
): readonly string[] {
  const isProduction = env === "production";
  const trimmed = rawValue?.trim();

  if (!trimmed) {
    if (isProduction) {
      throw new Error(
        "ALLOWED_ORIGINS is required in production (comma-separated https:// origins)."
      );
    }
    return DEFAULT_DEV_ORIGINS;
  }

  const seen = new Set<string>();
  const origins: string[] = [];
  for (const part of trimmed.split(",")) {
    const normalized = parseSingleOrigin(part, isProduction);
    if (!seen.has(normalized)) {
      seen.add(normalized);
      origins.push(normalized);
    }
  }

  if (origins.length === 0) {
    throw new Error("ALLOWED_ORIGINS must contain at least one valid origin.");
  }

  return Object.freeze(origins);
}

export function resolveEvalEndpointConfig(
  env: NodeEnv = resolveNodeEnv(),
  rawEnabled: string | undefined = process.env.ENABLE_EVAL_TOKEN_API,
  rawApiKey: string | undefined = process.env.EVAL_TOKEN_API_KEY
): { readonly enabled: boolean; readonly apiKey: string | undefined } {
  const isProduction = env === "production";
  const flag = rawEnabled?.trim().toLowerCase();
  const apiKey = rawApiKey?.trim() || undefined;

  if (flag === "false" || flag === "0") {
    return { enabled: false, apiKey: undefined };
  }

  if (isProduction) {
    // Disabled by default in production; requires explicit flag AND strong API key.
    if (flag !== "true" && flag !== "1") {
      return { enabled: false, apiKey: undefined };
    }
    if (!apiKey || apiKey.length < 24) {
      throw new Error(
        "EVAL_TOKEN_API_KEY (minimum 24 characters) is required when ENABLE_EVAL_TOKEN_API=true in production."
      );
    }
    return { enabled: true, apiKey };
  }

  // Non-production (development/test): enabled by default for local eval workflows;
  // if an API key is configured, it is still enforced on every request.
  return { enabled: true, apiKey };
}

export function loadCommerceSecurityConfig(): CommerceSecurityConfig {
  const nodeEnv = resolveNodeEnv();
  validateAuthTokenSecret(nodeEnv);
  const allowedOrigins = parseAllowedOrigins(process.env.ALLOWED_ORIGINS, nodeEnv);
  const evalCfg = resolveEvalEndpointConfig(
    nodeEnv,
    process.env.ENABLE_EVAL_TOKEN_API,
    process.env.EVAL_TOKEN_API_KEY
  );

  const trustProxy = parseTrustProxy(process.env.TRUST_PROXY);

  return {
    nodeEnv,
    isProduction: nodeEnv === "production",
    allowedOrigins,
    evalEndpointEnabled: evalCfg.enabled,
    evalApiKey: evalCfg.apiKey,
    trustProxy,
  };
}

/**
 * Strict CORS middleware backed by an explicit origin allowlist.
 * Never returns wildcard '*' with credentials. Requests without an Origin header
 * (server-to-server BFF/MCP/health probes) are permitted.
 */
export function createStrictCorsMiddleware(
  allowedOrigins: readonly string[]
): RequestHandler {
  const allowSet = new Set(allowedOrigins.map((origin) => origin.toLowerCase()));

  return (req: Request, res: Response, next: NextFunction): void => {
    const rawOrigin = req.headers.origin;
    if (typeof rawOrigin !== "string" || rawOrigin.trim().length === 0) {
      next();
      return;
    }

    const normalizedOrigin = rawOrigin.trim().toLowerCase();
    res.vary("Origin");

    if (!allowSet.has(normalizedOrigin)) {
      res.status(403).json({
        success: false,
        error: "CORS_ORIGIN_DENIED",
        message: "Origin is not allowed by CORS policy.",
      });
      return;
    }

    res.setHeader("Access-Control-Allow-Origin", rawOrigin.trim());
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET,POST,PATCH,PUT,DELETE,OPTIONS"
    );
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Authorization,Content-Type,Accept,X-Eval-Api-Key"
    );
    res.setHeader("Access-Control-Max-Age", "600");

    if (req.method.toUpperCase() === "OPTIONS") {
      res.status(204).end();
      return;
    }

    next();
  };
}

export function createEvalEndpointGuard(
  config: Pick<CommerceSecurityConfig, "evalEndpointEnabled" | "evalApiKey">
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!config.evalEndpointEnabled) {
      res.status(403).json({
        success: false,
        error: "EVAL_ENDPOINT_DISABLED",
        message: "The evaluation token endpoint is disabled in this environment.",
      });
      return;
    }

    if (config.evalApiKey) {
      const provided = req.get("x-eval-api-key")?.trim();
      if (!provided) {
        res.status(401).json({
          success: false,
          error: "EVAL_API_KEY_REQUIRED",
          message: "Evaluation API key header is required.",
        });
        return;
      }

      const expectedBuf = Buffer.from(config.evalApiKey, "utf8");
      const providedBuf = Buffer.from(provided, "utf8");
      if (
        expectedBuf.length !== providedBuf.length ||
        !timingSafeEqual(expectedBuf, providedBuf)
      ) {
        res.status(403).json({
          success: false,
          error: "EVAL_API_KEY_INVALID",
          message: "Invalid evaluation API key.",
        });
        return;
      }
    }

    next();
  };
}

export function securityHeadersMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  next();
}
