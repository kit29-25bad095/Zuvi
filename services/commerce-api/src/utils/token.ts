import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const DEFAULT_TOKEN_TTL_SECONDS = 24 * 60 * 60; // 24 hours

export interface AccessTokenPayload {
  sub: string;
  email: string;
  iat: number;
  exp: number;
}

export class TokenError extends Error {
  public readonly code: "INVALID_TOKEN" | "EXPIRED_TOKEN";

  constructor(code: "INVALID_TOKEN" | "EXPIRED_TOKEN", message: string) {
    super(message);
    this.name = "TokenError";
    this.code = code;
  }
}

let ephemeralDevSecret: string | null = null;

function getTokenSecret(): string {
  const configured =
    process.env.AUTH_TOKEN_SECRET?.trim() || process.env.JWT_SECRET?.trim();

  if (configured) {
    if (process.env.NODE_ENV === "production" && configured.length < 32) {
      throw new Error(
        "AUTH_TOKEN_SECRET must be at least 32 characters in production.",
      );
    }
    return configured;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "AUTH_TOKEN_SECRET is required in production.",
    );
  }

  if (!ephemeralDevSecret) {
    ephemeralDevSecret = randomBytes(32).toString("hex");
    console.warn(
      "[auth] AUTH_TOKEN_SECRET is not set; using an ephemeral secret for this process. Set AUTH_TOKEN_SECRET in .env for persistent tokens.",
    );
  }

  return ephemeralDevSecret;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, "base64url").toString("utf-8");
}

function sign(unsignedToken: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(unsignedToken).digest();
}

export function createAccessToken(
  user: { id: string; email: string },
  ttlSeconds: number = DEFAULT_TOKEN_TTL_SECONDS,
): { token: string; expiresIn: number } {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      iat: now,
      exp: now + ttlSeconds,
    } satisfies AccessTokenPayload),
  );

  const unsigned = `${header}.${payload}`;
  const signature = base64UrlEncode(sign(unsigned, getTokenSecret()));

  return {
    token: `${unsigned}.${signature}`,
    expiresIn: ttlSeconds,
  };
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new TokenError("INVALID_TOKEN", "Malformed bearer token");
  }

  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  if (!encodedHeader || !encodedPayload || !encodedSignature) {
    throw new TokenError("INVALID_TOKEN", "Malformed bearer token");
  }

  let header: unknown;
  try {
    header = JSON.parse(base64UrlDecode(encodedHeader));
  } catch {
    throw new TokenError("INVALID_TOKEN", "Invalid token header");
  }

  if (
    !header ||
    typeof header !== "object" ||
    (header as { alg?: unknown }).alg !== "HS256" ||
    (header as { typ?: unknown }).typ !== "JWT"
  ) {
    throw new TokenError("INVALID_TOKEN", "Unsupported token algorithm");
  }

  const unsigned = `${encodedHeader}.${encodedPayload}`;
  const expectedSig = sign(unsigned, getTokenSecret());

  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(encodedSignature, "base64url");
  } catch {
    throw new TokenError("INVALID_TOKEN", "Invalid token signature encoding");
  }

  if (
    providedSig.length !== expectedSig.length ||
    !timingSafeEqual(providedSig, expectedSig)
  ) {
    throw new TokenError("INVALID_TOKEN", "Invalid token signature");
  }

  let payload: unknown;
  try {
    payload = JSON.parse(base64UrlDecode(encodedPayload));
  } catch {
    throw new TokenError("INVALID_TOKEN", "Invalid token payload");
  }

  if (!payload || typeof payload !== "object") {
    throw new TokenError("INVALID_TOKEN", "Invalid token payload");
  }

  const p = payload as Partial<AccessTokenPayload>;
  if (
    typeof p.sub !== "string" ||
    !p.sub ||
    typeof p.email !== "string" ||
    !p.email ||
    typeof p.iat !== "number" ||
    typeof p.exp !== "number"
  ) {
    throw new TokenError("INVALID_TOKEN", "Token payload is missing required claims");
  }

  const now = Math.floor(Date.now() / 1000);
  if (p.exp <= now) {
    throw new TokenError("EXPIRED_TOKEN", "Bearer token has expired");
  }

  return {
    sub: p.sub,
    email: p.email,
    iat: p.iat,
    exp: p.exp,
  };
}
