import "server-only";
import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "zuvi_session";
export const DEFAULT_SESSION_MAX_AGE_SECONDS = 24 * 60 * 60;

export function getSessionCookieOptions(maxAgeSeconds = DEFAULT_SESSION_MAX_AGE_SECONDS) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: maxAgeSeconds,
  };
}

/**
 * Server-only accessor for the authenticated user's session token.
 * Never expose this value to Client Components, localStorage, or sessionStorage.
 */
export async function getSessionToken(): Promise<string | undefined> {
  const store = await cookies();
  const value = store.get(SESSION_COOKIE_NAME)?.value?.trim();
  return value && value.length > 0 ? value : undefined;
}

export async function hasSessionCookie(): Promise<boolean> {
  const token = await getSessionToken();
  return token !== undefined;
}

export async function setSessionCookie(
  token: string,
  maxAgeSeconds = DEFAULT_SESSION_MAX_AGE_SECONDS
): Promise<void> {
  const trimmed = token.trim();
  if (!trimmed) {
    throw new Error("Session token must be non-empty.");
  }
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, trimmed, getSessionCookieOptions(maxAgeSeconds));
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, "", {
    ...getSessionCookieOptions(0),
    maxAge: 0,
  });
}

/**
 * CSRF protection helper for mutating BFF route handlers.
 * Strictly requires an Origin header matching the request Host (and rejects cross-site Fetch Metadata).
 */
export function isSafeSameOriginRequest(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }

  const fetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite === "cross-site") {
    return false;
  }

  const originHeader = request.headers.get("origin")?.trim();
  const hostHeader = request.headers.get("host")?.trim();

  if (!originHeader || !hostHeader) {
    return false;
  }

  try {
    const originUrl = new URL(originHeader);
    if (originUrl.protocol !== "http:" && originUrl.protocol !== "https:") {
      return false;
    }
    return originUrl.host.toLowerCase() === hostHeader.toLowerCase();
  } catch {
    return false;
  }
}
