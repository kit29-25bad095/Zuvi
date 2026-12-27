import {
  hostHeaderValidationResponse,
  originValidationResponse,
  type McpHttpHandler,
} from "@modelcontextprotocol/server";
import type {
  NextFunction,
  Request as ExpressRequest,
  RequestHandler,
  Response as ExpressResponse,
} from "express";

const MAX_LOG_MESSAGE_LENGTH = 300;
const BEARER_TOKEN_RE = /\bBearer\s+\S+/gi;
const SENSITIVE_PARAM_RE =
  /\b(authorization|token|access_token|id_token|refresh_token|secret|password|api[_-]?key)=([^&\s]+)/gi;
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]+/g;

export function sanitizeLogMessage(
  error: unknown,
  maxLength: number = MAX_LOG_MESSAGE_LENGTH
): string {
  const raw = error instanceof Error ? error.message : String(error);
  const redacted = raw
    .replace(BEARER_TOKEN_RE, "Bearer [REDACTED]")
    .replace(SENSITIVE_PARAM_RE, "$1=[REDACTED]")
    .replace(CONTROL_CHARS_RE, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (redacted.length === 0) {
    return "Unknown error";
  }
  if (redacted.length > maxLength) {
    return `${redacted.slice(0, maxLength)}...`;
  }
  return redacted;
}

function buildRequestHeaders(req: ExpressRequest): Headers {
  const headers = new Headers();

  for (const [key, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) {
      for (const entry of value) {
        headers.append(key, entry);
      }
    } else if (value !== undefined) {
      headers.set(key, value);
    }
  }

  return headers;
}

function buildSafeRequestPath(req: ExpressRequest): string {
  const rawPath = req.originalUrl || req.url || "/";
  return rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
}

function buildRequestUrl(req: ExpressRequest): string {
  // Never trust arbitrary forwarded headers; trust proxy stays disabled by default.
  const protocol = req.protocol === "https" ? "https" : "http";
  const host = req.get("host") || "localhost";
  return `${protocol}://${host}${buildSafeRequestPath(req)}`;
}

function copyResponseHeaders(source: Headers, target: ExpressResponse): void {
  const setCookieValues =
    typeof source.getSetCookie === "function" ? source.getSetCookie() : [];

  source.forEach((value, key) => {
    if (key.toLowerCase() === "set-cookie") {
      return;
    }
    target.setHeader(key, value);
  });

  if (setCookieValues.length > 0) {
    target.setHeader("set-cookie", setCookieValues);
  }
}

async function pipeWebResponseBody(
  webResponse: Response,
  res: ExpressResponse
): Promise<void> {
  if (!webResponse.body) {
    if (!res.writableEnded && !res.destroyed) {
      res.end();
    }
    return;
  }

  const reader = webResponse.body.getReader();
  let cancelled = false;
  const cancelReader = (): void => {
    if (cancelled) {
      return;
    }
    cancelled = true;
    void reader.cancel().catch(() => {});
  };

  const onClose = (): void => {
    if (!res.writableEnded) {
      cancelReader();
    }
  };

  res.on("close", onClose);

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (res.destroyed || res.writableEnded) {
        cancelReader();
        break;
      }
      if (value && value.byteLength > 0) {
        const canContinue = res.write(value);
        if (!canContinue && !res.destroyed && !res.writableEnded) {
          await new Promise<void>((resolve) => {
            const onDone = (): void => {
              res.off("drain", onDone);
              res.off("close", onDone);
              resolve();
            };
            res.once("drain", onDone);
            res.once("close", onDone);
          });
        }
      }
    }
  } finally {
    res.off("close", onClose);
    if (res.destroyed && !res.writableEnded) {
      cancelReader();
    }
    reader.releaseLock();
    if (!res.writableEnded && !res.destroyed) {
      res.end();
    }
  }
}

async function writeWebResponse(
  webResponse: Response,
  res: ExpressResponse
): Promise<void> {
  res.status(webResponse.status);
  copyResponseHeaders(webResponse.headers, res);
  await pipeWebResponseBody(webResponse, res);
}

function sendInternalError(res: ExpressResponse): void {
  if (res.headersSent) {
    if (!res.writableEnded && !res.destroyed) {
      res.end();
    }
    return;
  }

  res.status(500).json({
    jsonrpc: "2.0",
    error: {
      code: -32603,
      message: "Internal server error",
    },
    id: null,
  });
}

export function createHostOriginValidationMiddleware(
  allowedHosts: readonly string[],
  allowedOrigins: readonly string[]
): RequestHandler {
  const hosts = [...allowedHosts];
  const origins = [...allowedOrigins];

  return async (
    req: ExpressRequest,
    res: ExpressResponse,
    next: NextFunction
  ): Promise<void> => {
    try {
      // Use a fixed base URL so malformed Host headers reach hostHeaderValidationResponse cleanly.
      const validationRequest = new Request(
        `http://localhost${buildSafeRequestPath(req)}`,
        {
          method: req.method.toUpperCase(),
          headers: buildRequestHeaders(req),
        }
      );

      const rejected =
        hostHeaderValidationResponse(validationRequest, hosts) ??
        originValidationResponse(validationRequest, origins);

      if (rejected) {
        await writeWebResponse(rejected, res);
        return;
      }

      next();
    } catch {
      sendInternalError(res);
    }
  };
}

export function createExpressMcpAdapter(handler: McpHttpHandler): RequestHandler {
  return async (req: ExpressRequest, res: ExpressResponse): Promise<void> => {
    const abortController = new AbortController();
    const onDisconnect = (): void => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    };

    res.on("close", onDisconnect);

    try {
      const method = req.method.toUpperCase();
      // Pass req.body via parsedBody only on POST so Express's drained stream is never read twice.
      const hasParsedBody = method === "POST" && req.body !== undefined;

      const webRequest = new Request(buildRequestUrl(req), {
        method,
        headers: buildRequestHeaders(req),
        signal: abortController.signal,
      });

      const webResponse = await handler.fetch(webRequest, {
        ...(hasParsedBody ? { parsedBody: req.body } : {}),
      });

      await writeWebResponse(webResponse, res);
    } catch {
      sendInternalError(res);
    } finally {
      res.off("close", onDisconnect);
    }
  };
}
