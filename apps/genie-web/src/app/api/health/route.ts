import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Minimal process liveness endpoint for hosting health checks.
 * Intentionally does not probe downstream services (Commerce API, MCP, Neon, Gemini)
 * and never exposes environment values or internal URLs.
 */
export function GET() {
  return NextResponse.json(
    {
      status: "ok",
      service: "genie-web",
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
