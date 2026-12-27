export type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

export interface CommerceApiErrorDetail {
  readonly field: string;
  readonly message: string;
}

export class CommerceApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: readonly CommerceApiErrorDetail[];

  constructor(
    status: number,
    code: string,
    message: string,
    details?: readonly CommerceApiErrorDetail[]
  ) {
    super(message);
    this.name = "CommerceApiError";
    this.status = status;
    this.code = code;
    if (details !== undefined && details.length > 0) {
      this.details = Object.freeze(details.map((detail) => Object.freeze({ ...detail })));
    }
  }
}

export interface CommerceApiRequestOptions {
  readonly method?: HttpMethod;
  readonly query?: Readonly<Record<string, string | number | boolean | undefined>>;
  readonly body?: unknown;
  readonly requiresAuth?: boolean;
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
}

export interface CommerceApiClient {
  request<T = Record<string, unknown>>(
    path: string,
    options?: CommerceApiRequestOptions
  ): Promise<T>;
}

export interface CreateCommerceApiClientOptions {
  readonly baseUrl: string;
  readonly authorization?: string;
  readonly defaultTimeoutMs?: number;
  readonly fetchImpl?: typeof fetch;
}

export const DEFAULT_COMMERCE_API_TIMEOUT_MS = 10_000;

const MAX_ERROR_MESSAGE_LENGTH = 300;
const MAX_ERROR_DETAILS = 20;
const MAX_DETAIL_FIELD_LENGTH = 100;
const MAX_DETAIL_MESSAGE_LENGTH = 200;

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]+/g;
const BEARER_TOKEN_RE = /\bBearer(?:\s+|%20|\+)\S+/gi;
const BASIC_AUTH_RE = /\bBasic(?:\s+|%20|\+)\S+/gi;
const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const SENSITIVE_PARAM_RE =
  /\b(authorization|token|access_token|id_token|refresh_token|secret|password|api[_-]?key)=([^&\s]+)/gi;
const SENSITIVE_COLON_RE =
  /\b(authorization|token|access_token|id_token|refresh_token|secret|password|api[_-]?key)(["']?\s*:\s*["']?)([^"',\s}]+)/gi;
const SAFE_ERROR_CODE_RE = /^[A-Z0-9][A-Z0-9_:-]{0,63}$/i;
const ALLOWED_METHODS: ReadonlySet<string> = new Set([
  "GET",
  "POST",
  "PATCH",
  "PUT",
  "DELETE",
]);
const ENCODED_TRAVERSAL_RE = /%(?:2e|2f|5c|25)/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizeText(raw: string, maxLength: number): string {
  const cleaned = raw
    .replace(BEARER_TOKEN_RE, "Bearer [REDACTED]")
    .replace(BASIC_AUTH_RE, "Basic [REDACTED]")
    .replace(JWT_RE, "[REDACTED_JWT]")
    .replace(SENSITIVE_PARAM_RE, "$1=[REDACTED]")
    .replace(SENSITIVE_COLON_RE, "$1$2[REDACTED]")
    .replace(CONTROL_CHARS_RE, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length > maxLength) {
    return `${cleaned.slice(0, maxLength)}...`;
  }
  return cleaned;
}

function sanitizeErrorCode(raw: unknown): string {
  if (typeof raw !== "string") {
    return "UPSTREAM_API_ERROR";
  }
  const trimmed = raw.trim();
  if (!SAFE_ERROR_CODE_RE.test(trimmed)) {
    return "UPSTREAM_API_ERROR";
  }
  return trimmed;
}

function sanitizeErrorDetails(raw: unknown): CommerceApiErrorDetail[] | undefined {
  if (!Array.isArray(raw)) {
    return undefined;
  }

  const sanitized: CommerceApiErrorDetail[] = [];
  for (const item of raw) {
    if (sanitized.length >= MAX_ERROR_DETAILS) {
      break;
    }
    if (!isRecord(item)) {
      continue;
    }
    const field =
      typeof item.field === "string"
        ? sanitizeText(item.field, MAX_DETAIL_FIELD_LENGTH)
        : "field";
    const message =
      typeof item.message === "string"
        ? sanitizeText(item.message, MAX_DETAIL_MESSAGE_LENGTH)
        : "Invalid value";

    if (message.length > 0) {
      sanitized.push({
        field: field.length > 0 ? field : "field",
        message,
      });
    }
  }

  return sanitized.length > 0 ? sanitized : undefined;
}

function extractValidBearerHeader(raw: string | undefined): string | undefined {
  if (!raw) {
    return undefined;
  }
  const trimmed = raw.trim();
  if (CONTROL_CHARS_RE.test(trimmed)) {
    return undefined;
  }
  const parts = trimmed.split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer" || parts[1].length === 0) {
    return undefined;
  }
  return `Bearer ${parts[1]}`;
}

function parseBaseUrl(rawBaseUrl: string): { origin: string; prefix: string } {
  const trimmed = rawBaseUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Commerce API baseUrl must be a valid URL.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Commerce API baseUrl must use http or https protocol.");
  }
  if (parsed.username !== "" || parsed.password !== "") {
    throw new Error("Commerce API baseUrl must not include credentials.");
  }
  if (parsed.search !== "" || parsed.hash !== "") {
    throw new Error("Commerce API baseUrl must not include query parameters or fragments.");
  }

  return {
    origin: parsed.origin,
    prefix: parsed.pathname.replace(/\/+$/, ""),
  };
}

function buildSafeUrl(
  base: { origin: string; prefix: string },
  path: string,
  query: CommerceApiRequestOptions["query"]
): URL {
  if (typeof path !== "string" || path.length === 0) {
    throw new CommerceApiError(400, "UPSTREAM_INVALID_REQUEST", "API path must be a non-empty string");
  }
  if (CONTROL_CHARS_RE.test(path) || /\s/.test(path) || path.includes("\\")) {
    throw new CommerceApiError(400, "UPSTREAM_INVALID_REQUEST", "API path contains invalid characters");
  }
  if (
    !path.startsWith("/api/") ||
    path.startsWith("//") ||
    path.includes("://") ||
    path.includes("?") ||
    path.includes("#")
  ) {
    throw new CommerceApiError(
      400,
      "UPSTREAM_INVALID_REQUEST",
      "API path must be a relative /api/... path"
    );
  }
  if (ENCODED_TRAVERSAL_RE.test(path)) {
    throw new CommerceApiError(
      400,
      "UPSTREAM_INVALID_REQUEST",
      "API path contains disallowed encoded characters"
    );
  }

  const segments = path.split("/");
  for (const segment of segments) {
    if (segment === "." || segment === "..") {
      throw new CommerceApiError(
        400,
        "UPSTREAM_INVALID_REQUEST",
        "API path must not contain traversal segments"
      );
    }
  }

  const fullPath = `${base.prefix}${path}`;
  const url = new URL(fullPath, `${base.origin}/`);
  const expectedPrefix = `${base.prefix}/api/`;

  if (url.origin !== base.origin || !url.pathname.startsWith(expectedPrefix)) {
    throw new CommerceApiError(
      400,
      "UPSTREAM_INVALID_REQUEST",
      "API path resolves outside the configured Commerce API origin"
    );
  }

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined) {
        continue;
      }
      if (typeof value === "number" && !Number.isFinite(value)) {
        throw new CommerceApiError(
          400,
          "UPSTREAM_INVALID_REQUEST",
          "Query parameter number must be finite"
        );
      }
      url.searchParams.set(key, String(value));
    }
  }

  return url;
}

function isJsonContentType(contentType: string | null): boolean {
  if (!contentType) {
    return false;
  }
  const mediaType = contentType.split(";", 1)[0]?.trim().toLowerCase() ?? "";
  return mediaType === "application/json" || mediaType.endsWith("+json");
}

function isRedirectError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const message = error.message.toLowerCase();
  if (message.includes("redirect")) {
    return true;
  }
  const cause = (error as { cause?: unknown }).cause;
  if (cause instanceof Error && cause.message.toLowerCase().includes("redirect")) {
    return true;
  }
  return false;
}

function toUpstreamError(
  status: number,
  parsed: unknown,
  fallbackCode: string,
  fallbackMessage: string
): CommerceApiError {
  if (!isRecord(parsed)) {
    return new CommerceApiError(status, fallbackCode, fallbackMessage);
  }

  const code =
    typeof parsed.error === "string" ? sanitizeErrorCode(parsed.error) : fallbackCode;
  const rawMessage = typeof parsed.message === "string" ? parsed.message : "";
  const sanitizedMessage = sanitizeText(rawMessage, MAX_ERROR_MESSAGE_LENGTH);
  const message = sanitizedMessage.length > 0 ? sanitizedMessage : fallbackMessage;
  const details = sanitizeErrorDetails(parsed.details);

  return new CommerceApiError(status, code, message, details);
}

export function createCommerceApiClient(
  options: CreateCommerceApiClientOptions
): CommerceApiClient {
  const base = parseBaseUrl(options.baseUrl);
  const bearerHeader = extractValidBearerHeader(options.authorization);
  const defaultTimeoutMs = options.defaultTimeoutMs ?? DEFAULT_COMMERCE_API_TIMEOUT_MS;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  if (!Number.isFinite(defaultTimeoutMs) || defaultTimeoutMs <= 0) {
    throw new Error("defaultTimeoutMs must be a positive finite number.");
  }

  return {
    async request<T = Record<string, unknown>>(
      path: string,
      requestOptions: CommerceApiRequestOptions = {}
    ): Promise<T> {
      const method = (requestOptions.method ?? "GET").toUpperCase() as HttpMethod;
      if (!ALLOWED_METHODS.has(method)) {
        throw new CommerceApiError(
          400,
          "UPSTREAM_INVALID_REQUEST",
          "Unsupported HTTP method"
        );
      }

      const requiresAuth = requestOptions.requiresAuth === true;
      if (requiresAuth && !bearerHeader) {
        throw new CommerceApiError(
          401,
          "AUTH_MISSING_TOKEN",
          "Authorization Bearer token is required"
        );
      }

      const timeoutMs = requestOptions.timeoutMs ?? defaultTimeoutMs;
      if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
        throw new CommerceApiError(
          400,
          "UPSTREAM_INVALID_REQUEST",
          "timeoutMs must be a positive finite number"
        );
      }

      const url = buildSafeUrl(base, path, requestOptions.query);

      if (requestOptions.signal?.aborted) {
        throw new CommerceApiError(499, "REQUEST_ABORTED", "Request was cancelled");
      }

      const headers = new Headers({
        Accept: "application/json",
      });

      if (requiresAuth && bearerHeader) {
        headers.set("Authorization", bearerHeader);
      }

      let serializedBody: string | undefined;
      if (requestOptions.body !== undefined && method !== "GET") {
        try {
          serializedBody = JSON.stringify(requestOptions.body);
        } catch {
          throw new CommerceApiError(
            400,
            "UPSTREAM_INVALID_REQUEST",
            "Request body could not be serialized to JSON"
          );
        }
        headers.set("Content-Type", "application/json");
      }

      const controller = new AbortController();
      let timedOut = false;
      let callerAborted = false;

      const onCallerAbort = (): void => {
        callerAborted = true;
        controller.abort();
      };

      const timeoutTimer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);

      requestOptions.signal?.addEventListener("abort", onCallerAbort, { once: true });

      let response: Response;
      let rawText: string;

      try {
        response = await fetchImpl(url, {
          method,
          headers,
          body: serializedBody,
          redirect: "error",
          signal: controller.signal,
        });

        rawText = await response.text();
      } catch (error) {
        if (timedOut) {
          throw new CommerceApiError(
            504,
            "UPSTREAM_TIMEOUT",
            "Commerce API request timed out"
          );
        }
        if (callerAborted || requestOptions.signal?.aborted) {
          throw new CommerceApiError(499, "REQUEST_ABORTED", "Request was cancelled");
        }
        if (isRedirectError(error)) {
          throw new CommerceApiError(
            502,
            "UPSTREAM_INVALID_RESPONSE",
            "Commerce API redirect was rejected"
          );
        }
        throw new CommerceApiError(
          503,
          "UPSTREAM_UNAVAILABLE",
          "Commerce API is unavailable"
        );
      } finally {
        clearTimeout(timeoutTimer);
        requestOptions.signal?.removeEventListener("abort", onCallerAbort);
      }

      const jsonHeader = isJsonContentType(response.headers.get("content-type"));
      const trimmedBody = rawText.trim();

      if (trimmedBody.length === 0) {
        if (!response.ok) {
          throw new CommerceApiError(
            response.status,
            "UPSTREAM_NON_JSON_ERROR",
            `Commerce API returned HTTP ${response.status}`
          );
        }
        return undefined as T;
      }

      if (!jsonHeader) {
        if (!response.ok) {
          throw new CommerceApiError(
            response.status,
            "UPSTREAM_NON_JSON_ERROR",
            `Commerce API returned HTTP ${response.status}`
          );
        }
        throw new CommerceApiError(
          response.status,
          "UPSTREAM_INVALID_RESPONSE",
          "Commerce API returned a non-JSON response"
        );
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        if (!response.ok) {
          throw new CommerceApiError(
            response.status,
            "UPSTREAM_NON_JSON_ERROR",
            `Commerce API returned HTTP ${response.status}`
          );
        }
        throw new CommerceApiError(
          response.status,
          "UPSTREAM_INVALID_RESPONSE",
          "Commerce API returned invalid JSON"
        );
      }

      if (!response.ok) {
        throw toUpstreamError(
          response.status,
          parsed,
          "UPSTREAM_API_ERROR",
          `Commerce API returned HTTP ${response.status}`
        );
      }

      if (isRecord(parsed) && parsed.success === false) {
        throw toUpstreamError(
          response.status,
          parsed,
          "UPSTREAM_API_ERROR",
          "Commerce API request failed"
        );
      }

      return parsed as T;
    },
  };
}
