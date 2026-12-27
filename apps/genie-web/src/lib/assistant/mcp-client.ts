import { AssistantError } from "./schemas";
import { sanitizeAssistantText } from "./sanitizer";

const DEFAULT_MCP_TIMEOUT_MS = 12_000;
const MAX_MCP_RESPONSE_BYTES = 2 * 1024 * 1024;
const BEARER_HEADER_RE = /^Bearer\s+\S+$/i;

export interface McpToolCallResult {
  readonly isError: boolean;
  readonly payload: unknown;
  readonly errorCode?: string;
  readonly errorMessage?: string;
  readonly status?: number;
}

export interface McpClientOptions {
  readonly endpointUrl: string;
  readonly authorization?: string;
  readonly timeoutMs?: number;
  readonly fetchImpl?: typeof fetch;
}

export interface McpToolClient {
  callTool(
    toolName: string,
    args: Record<string, unknown>,
    options: {
      readonly requiresAuth: boolean;
      readonly signal?: AbortSignal;
    }
  ): Promise<McpToolCallResult>;
}

function validateMcpEndpointUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new AssistantError(500, "MCP_CONFIG_ERROR", "Invalid MCP server URL configuration.");
  }

  if (
    (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
    parsed.username !== "" ||
    parsed.password !== "" ||
    parsed.search !== "" ||
    parsed.hash !== ""
  ) {
    throw new AssistantError(
      500,
      "MCP_CONFIG_ERROR",
      "MCP server URL must be a clean http/https URL without credentials, query, or fragment."
    );
  }

  return parsed;
}

function extractMcpRpcObject(contentType: string, rawText: string): Record<string, unknown> {
  if (contentType.includes("text/event-stream")) {
    const lines = rawText.split(/\r?\n/);
    for (const line of lines) {
      if (line.startsWith("data: ") && line.length > 6) {
        const parsed = JSON.parse(line.slice(6)) as unknown;
        if (typeof parsed === "object" && parsed !== null) {
          return parsed as Record<string, unknown>;
        }
      }
    }
    throw new AssistantError(
      502,
      "MCP_INVALID_RESPONSE",
      "Received an incomplete event stream from the MCP server."
    );
  }

  const parsed = JSON.parse(rawText) as unknown;
  if (typeof parsed !== "object" || parsed === null) {
    throw new AssistantError(
      502,
      "MCP_INVALID_RESPONSE",
      "Received an invalid JSON-RPC payload from the MCP server."
    );
  }
  return parsed as Record<string, unknown>;
}

function parseToolContentPayload(result: Record<string, unknown>): unknown {
  const content = result.content;
  if (!Array.isArray(content) || content.length === 0) {
    return null;
  }

  const first = content[0];
  if (typeof first !== "object" || first === null) {
    return null;
  }

  const text = (first as { text?: unknown }).text;
  if (typeof text !== "string" || text.trim().length === 0) {
    return null;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { text: sanitizeAssistantText(text, 2000) };
  }
}

/**
 * Creates a request-scoped, stateless Streamable HTTP JSON-RPC 2.0 MCP client.
 * Never caches credentials globally and validates endpoints strictly.
 */
export function createMcpToolClient(options: McpClientOptions): McpToolClient {
  const endpointUrl = validateMcpEndpointUrl(options.endpointUrl);
  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs =
    typeof options.timeoutMs === "number" &&
    Number.isFinite(options.timeoutMs) &&
    options.timeoutMs > 0
      ? Math.min(options.timeoutMs, 60_000)
      : DEFAULT_MCP_TIMEOUT_MS;
  const authorization = options.authorization?.trim();
  let rpcSeq = 0;

  return {
    async callTool(toolName, args, callOpts): Promise<McpToolCallResult> {
      const headers = new Headers({
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      });

      if (callOpts.requiresAuth) {
        if (!authorization || !BEARER_HEADER_RE.test(authorization)) {
          throw new AssistantError(
            401,
            "AUTH_MISSING_TOKEN",
            "Please sign in to access your cart, order previews, and order tracking."
          );
        }
        headers.set("Authorization", authorization);
      }

      rpcSeq += 1;
      const body = JSON.stringify({
        jsonrpc: "2.0",
        id: rpcSeq,
        method: "tools/call",
        params: {
          name: toolName,
          arguments: args,
        },
      });

      const controller = new AbortController();
      let timedOut = false;
      const onAbort = () => controller.abort();
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);
      callOpts.signal?.addEventListener("abort", onAbort, { once: true });

      let response: Response;
      let rawText: string;
      try {
        response = await fetchFn(endpointUrl, {
          method: "POST",
          headers,
          body,
          redirect: "error",
          cache: "no-store",
          signal: controller.signal,
        });
        rawText = await response.text();
      } catch {
        if (timedOut) {
          throw new AssistantError(
            504,
            "MCP_TIMEOUT",
            "The MCP server request timed out. Please try again."
          );
        }
        if (callOpts.signal?.aborted) {
          throw new AssistantError(499, "REQUEST_ABORTED", "The request was cancelled.");
        }
        throw new AssistantError(
          503,
          "MCP_UNAVAILABLE",
          "Zuvi's ordering tool server is currently unavailable. Please make sure the MCP server is running and try again."
        );
      } finally {
        clearTimeout(timer);
        callOpts.signal?.removeEventListener("abort", onAbort);
      }

      if (Buffer.byteLength(rawText, "utf8") > MAX_MCP_RESPONSE_BYTES) {
        throw new AssistantError(
          502,
          "MCP_RESPONSE_TOO_LARGE",
          "Received an unexpectedly large response from the MCP server."
        );
      }

      if (response.status === 401 || response.status === 403) {
        throw new AssistantError(
          response.status,
          "MCP_AUTH_FAILED",
          "Authentication failed while calling the ordering service. Please sign in again."
        );
      }

      if (!response.ok) {
        throw new AssistantError(
          502,
          "MCP_HTTP_ERROR",
          `The MCP server returned HTTP ${response.status}.`
        );
      }

      let rpc: Record<string, unknown>;
      try {
        rpc = extractMcpRpcObject(response.headers.get("content-type") ?? "", rawText);
      } catch (err) {
        if (err instanceof AssistantError) throw err;
        throw new AssistantError(
          502,
          "MCP_INVALID_RESPONSE",
          "Could not parse the response from the MCP server."
        );
      }

      if (rpc.error && typeof rpc.error === "object") {
        const errObj = rpc.error as { code?: unknown; message?: unknown };
        const message =
          typeof errObj.message === "string"
            ? sanitizeAssistantText(errObj.message, 300)
            : "MCP tool execution failed.";
        return {
          isError: true,
          payload: { success: false, error: "MCP_RPC_ERROR", message },
          errorCode: "MCP_RPC_ERROR",
          errorMessage: message,
        };
      }

      if (!rpc.result || typeof rpc.result !== "object") {
        throw new AssistantError(
          502,
          "MCP_INVALID_RESPONSE",
          "The MCP server returned an empty tool result."
        );
      }

      const resultObj = rpc.result as Record<string, unknown>;
      const payload = parseToolContentPayload(resultObj);
      const isError = resultObj.isError === true;

      if (isError && payload && typeof payload === "object") {
        const errPayload = payload as {
          error?: unknown;
          message?: unknown;
          status?: unknown;
        };
        const errorCode =
          typeof errPayload.error === "string" ? errPayload.error : "TOOL_ERROR";
        const errorMessage =
          typeof errPayload.message === "string"
            ? sanitizeAssistantText(errPayload.message, 400)
            : "The backend tool rejected this request.";
        const status =
          typeof errPayload.status === "number" ? errPayload.status : undefined;

        return {
          isError: true,
          payload,
          errorCode,
          errorMessage,
          status,
        };
      }

      return {
        isError,
        payload,
      };
    },
  };
}
