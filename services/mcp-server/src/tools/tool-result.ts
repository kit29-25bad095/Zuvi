import type { CallToolResult, ToolErrorResult } from "@modelcontextprotocol/server";
import { CommerceApiError } from "../client/commerce-api.client.js";

export function toToolSuccess(payload: unknown): CallToolResult {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(payload),
      },
    ],
  };
}

export function toToolError(error: unknown): ToolErrorResult {
  if (error instanceof CommerceApiError) {
    const body = {
      success: false,
      error: error.code,
      status: error.status,
      message: error.message,
      ...(error.details !== undefined ? { details: error.details } : {}),
    };

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(body),
        },
      ],
      isError: true,
    };
  }

  return {
    content: [
      {
        type: "text",
        text: JSON.stringify({
          success: false,
          error: "INTERNAL_ERROR",
          message: "Tool execution failed due to an unexpected error.",
        }),
      },
    ],
    isError: true,
  };
}
