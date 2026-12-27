import "server-only";
import { getServerConfig } from "./config";
import { getSessionToken } from "./session";

export type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

export interface CommerceBffErrorDetail {
  readonly field: string;
  readonly message: string;
}

export class CommerceBffError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: readonly CommerceBffErrorDetail[];

  constructor(
    status: number,
    code: string,
    message: string,
    details?: readonly CommerceBffErrorDetail[]
  ) {
    super(message);
    this.name = "CommerceBffError";
    this.status = status;
    this.code = code;
    if (details && details.length > 0) {
      this.details = details;
    }
  }
}

export interface CommerceBffRequestOptions {
  readonly method?: HttpMethod;
  readonly query?: Readonly<Record<string, string | number | boolean | undefined>>;
  readonly body?: unknown;
  readonly requiresAuth?: boolean;
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_TIMEOUT_MS = 60_000;
const MAX_API_PATH_LENGTH = 256;
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]+/g;
const BEARER_RE = /\bBearer(?:\s+|%20|\+)\S+/gi;
const BASIC_RE = /\bBasic(?:\s+|%20|\+)\S+/gi;
const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const SENSITIVE_KV_RE =
  /\b(?:authorization|access_?token|api_?key|jwt_?secret|auth_?token_?secret|database_?url|password)\s*[:=]\s*(?!(?:Bearer|Basic)\s+\[REDACTED\])\S+/gi;
const ALLOWED_API_PREFIXES = new Set([
  "auth",
  "profile",
  "addresses",
  "cart",
  "orders",
  "assurance",
  "constraints",
  "restaurants",
  "dishes",
]);
const API_PATH_SEGMENT_RE = /^[A-Za-z0-9_-]+$/;

export function sanitizeBffMessage(raw: string): string {
  const cleaned = raw
    .replace(BEARER_RE, "Bearer [REDACTED]")
    .replace(BASIC_RE, "Basic [REDACTED]")
    .replace(JWT_RE, "[REDACTED_JWT]")
    .replace(SENSITIVE_KV_RE, "[REDACTED]")
    .replace(CONTROL_CHARS_RE, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > 300 ? `${cleaned.slice(0, 300)}...` : cleaned;
}

function rejectInvalidPath(reason: string): never {
  throw new CommerceBffError(400, "INVALID_API_PATH", reason);
}

/**
 * Strictly validates a relative Commerce API path before sending any server-side request.
 * Blocks raw and encoded traversal, double-encoding, absolute/protocol-relative URLs,
 * query/fragment/authority smuggling, and disallowed API prefixes.
 */
export function validateApiPath(rawPath: string): string {
  if (typeof rawPath !== "string" || rawPath.length === 0) {
    rejectInvalidPath("API path must be a non-empty relative /api/... path.");
  }

  if (rawPath.length > MAX_API_PATH_LENGTH) {
    rejectInvalidPath("API path exceeds maximum allowed length.");
  }

  if (rawPath !== rawPath.trim() || /[\u0000-\u0020\u007F]/.test(rawPath)) {
    rejectInvalidPath("API path must not contain whitespace or control characters.");
  }

  if (rawPath.includes("\\")) {
    rejectInvalidPath("API path must not contain backslashes.");
  }

  // Reject any percent-encoded sequences (including %2e%2e, %252e, %2f, %5c, %00)
  // and verify multi-pass decoding cannot expose hidden traversal characters.
  if (rawPath.includes("%")) {
    let decoded = rawPath;
    for (let pass = 0; pass < 3; pass += 1) {
      let next: string;
      try {
        next = decodeURIComponent(decoded);
      } catch {
        rejectInvalidPath("API path contains malformed percent-encoding.");
      }
      if (next === decoded) {
        break;
      }
      decoded = next;
    }
    if (
      decoded.includes("..") ||
      decoded.includes("\\") ||
      decoded.includes("?") ||
      decoded.includes("#") ||
      decoded.includes("@") ||
      /[\u0000-\u0020\u007F]/.test(decoded)
    ) {
      rejectInvalidPath("API path contains disallowed encoded characters.");
    }
    rejectInvalidPath("API path must not contain percent-encoded sequences.");
  }

  if (
    !rawPath.startsWith("/api/") ||
    rawPath.startsWith("//") ||
    rawPath.includes("://") ||
    rawPath.includes("?") ||
    rawPath.includes("#") ||
    rawPath.includes("@") ||
    rawPath.includes(":") ||
    rawPath.includes(";") ||
    rawPath.includes("..") ||
    rawPath.includes("//") ||
    rawPath.endsWith("/")
  ) {
    rejectInvalidPath("API path must be a normalized relative /api/... path.");
  }

  const segments = rawPath.slice("/api/".length).split("/");
  if (segments.length === 0 || segments.some((segment) => segment.length === 0)) {
    rejectInvalidPath("API path must contain at least one valid segment after /api/.");
  }

  const prefix = segments[0];
  if (!ALLOWED_API_PREFIXES.has(prefix)) {
    rejectInvalidPath("API path prefix is not permitted by the BFF.");
  }

  for (const segment of segments) {
    if (segment === "." || segment === ".." || !API_PATH_SEGMENT_RE.test(segment)) {
      rejectInvalidPath("API path contains an invalid segment.");
    }
  }

  return rawPath;
}

export function buildApiUrl(
  baseUrl: string,
  path: string,
  query?: CommerceBffRequestOptions["query"]
): URL {
  const safePath = validateApiPath(path);

  let base: URL;
  try {
    const normalizedBase = baseUrl.trim().replace(/\/+$/, "");
    base = new URL(`${normalizedBase}/`);
  } catch {
    throw new CommerceBffError(500, "INVALID_BASE_URL", "Invalid Commerce API base URL configuration.");
  }

  if (
    (base.protocol !== "http:" && base.protocol !== "https:") ||
    base.username !== "" ||
    base.password !== "" ||
    base.search !== "" ||
    base.hash !== ""
  ) {
    throw new CommerceBffError(500, "INVALID_BASE_URL", "Commerce API base URL must be a clean http/https origin.");
  }

  const target = new URL(safePath, base);
  if (
    target.origin !== base.origin ||
    target.protocol !== base.protocol ||
    target.username !== "" ||
    target.password !== "" ||
    target.pathname !== safePath ||
    target.search !== "" ||
    target.hash !== ""
  ) {
    rejectInvalidPath("API path failed normalized origin verification.");
  }

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) {
        target.searchParams.set(key, String(value));
      }
    }
  }

  return target;
}

/**
 * Server-only typed wrapper for calling the Zuvi Commerce API.
 * Reads the Bearer token strictly from the HttpOnly session cookie when requiresAuth is true.
 */
export async function commerceBffRequest<T>(
  path: string,
  options: CommerceBffRequestOptions = {}
): Promise<T> {
  const { commerceApiUrl } = getServerConfig();
  const method = (options.method ?? "GET").toUpperCase() as HttpMethod;
  const requiresAuth = options.requiresAuth === true;
  const rawTimeout = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timeoutMs =
    typeof rawTimeout === "number" && Number.isFinite(rawTimeout) && rawTimeout > 0
      ? Math.min(rawTimeout, MAX_TIMEOUT_MS)
      : DEFAULT_TIMEOUT_MS;

  // Validate API path before reading session credentials or touching the network.
  const url = buildApiUrl(commerceApiUrl, path, options.query);

  const headers = new Headers({ Accept: "application/json" });

  if (requiresAuth) {
    const token = await getSessionToken();
    if (!token) {
      throw new CommerceBffError(401, "AUTH_MISSING_TOKEN", "Please sign in to continue.");
    }
    headers.set("Authorization", `Bearer ${token}`);
  }

  let body: string | undefined;
  if (options.body !== undefined && method !== "GET") {
    try {
      body = JSON.stringify(options.body);
    } catch {
      throw new CommerceBffError(400, "INVALID_BODY", "Request body could not be serialized.");
    }
    headers.set("Content-Type", "application/json");
  }

  const controller = new AbortController();
  let timedOut = false;

  const onAbort = () => controller.abort();
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  options.signal?.addEventListener("abort", onAbort, { once: true });

  let response: Response;
  let text: string;
  try {
    response = await fetch(url, {
      method,
      headers,
      body,
      redirect: "error",
      cache: "no-store",
      signal: controller.signal,
    });
    text = await response.text();
  } catch {
    if (timedOut) {
      throw new CommerceBffError(504, "UPSTREAM_TIMEOUT", "The Commerce API request timed out.");
    }
    if (options.signal?.aborted) {
      throw new CommerceBffError(499, "REQUEST_ABORTED", "The request was cancelled.");
    }
    throw new CommerceBffError(503, "UPSTREAM_UNAVAILABLE", "Could not reach the Commerce API.");
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", onAbort);
  }

  if (text.trim().length === 0) {
    if (!response.ok) {
      throw new CommerceBffError(
        response.status,
        "UPSTREAM_ERROR",
        `Request failed with status ${response.status}.`
      );
    }
    return undefined as T;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new CommerceBffError(
      response.status,
      "UPSTREAM_INVALID_RESPONSE",
      "Received an unexpected response from the Commerce API."
    );
  }

  const obj =
    typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : null;

  if (!response.ok || (obj && obj.success === false)) {
    const code =
      obj && typeof obj.error === "string" ? obj.error : "UPSTREAM_API_ERROR";
    const message =
      obj && typeof obj.message === "string"
        ? sanitizeBffMessage(obj.message)
        : `Request failed with status ${response.status}.`;
    const details =
      obj && Array.isArray(obj.details)
        ? obj.details
            .filter(
              (item): item is CommerceBffErrorDetail =>
                typeof item === "object" &&
                item !== null &&
                typeof (item as { field?: unknown }).field === "string" &&
                typeof (item as { message?: unknown }).message === "string"
            )
            .slice(0, 20)
            .map((item) => ({
              field: sanitizeBffMessage(item.field),
              message: sanitizeBffMessage(item.message),
            }))
        : undefined;
    throw new CommerceBffError(response.status, code, message, details);
  }

  return parsed as T;
}
