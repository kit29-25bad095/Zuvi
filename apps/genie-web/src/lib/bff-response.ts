import "server-only";
import { NextResponse } from "next/server";
import type { ZodError } from "zod";
import { CommerceBffError } from "./commerce-bff";
import { isSafeSameOriginRequest } from "./session";

const MAX_JSON_BODY_BYTES = 64 * 1024;

export function noStoreJson<T>(body: T, status = 200): NextResponse<T> {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      Pragma: "no-cache",
    },
  });
}

export function assertSameOrigin(request: Request): NextResponse | null {
  if (!isSafeSameOriginRequest(request)) {
    return noStoreJson(
      {
        success: false,
        error: "CSRF_REJECTED",
        message: "Cross-origin or missing-origin state-changing requests are not allowed.",
      },
      403
    );
  }
  return null;
}

export async function readBoundedJson(
  request: Request,
  maxBytes = MAX_JSON_BODY_BYTES
): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return {
      ok: false,
      response: noStoreJson(
        {
          success: false,
          error: "INVALID_REQUEST",
          message: "Could not read request body.",
        },
        400
      ),
    };
  }

  if (Buffer.byteLength(raw, "utf8") > maxBytes) {
    return {
      ok: false,
      response: noStoreJson(
        {
          success: false,
          error: "PAYLOAD_TOO_LARGE",
          message: "Request payload exceeds the maximum allowed size.",
        },
        413
      ),
    };
  }

  if (raw.trim().length === 0) {
    return { ok: true, data: {} };
  }

  try {
    return { ok: true, data: JSON.parse(raw) };
  } catch {
    return {
      ok: false,
      response: noStoreJson(
        {
          success: false,
          error: "INVALID_JSON",
          message: "Request body contains invalid JSON.",
        },
        400
      ),
    };
  }
}

export function validationErrorResponse(
  error: ZodError,
  message = "Please check the submitted fields."
): NextResponse {
  return noStoreJson(
    {
      success: false,
      error: "VALIDATION_ERROR",
      message,
      details: error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message,
      })),
    },
    400
  );
}

export function bffErrorResponse(
  error: unknown,
  fallbackMessage = "The request could not be completed."
): NextResponse {
  if (error instanceof CommerceBffError) {
    const payload: Record<string, unknown> = {
      success: false,
      error: error.code,
      message: error.message,
    };
    if (error.details && error.details.length > 0) {
      payload.details = error.details;
    }
    return noStoreJson(payload, error.status);
  }

  return noStoreJson(
    {
      success: false,
      error: "INTERNAL_ERROR",
      message: fallbackMessage,
    },
    500
  );
}
