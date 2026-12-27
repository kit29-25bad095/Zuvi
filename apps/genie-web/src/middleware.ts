import { NextResponse, type NextRequest } from "next/server";

/**
 * Applies baseline security headers to app and API responses.
 * Authentication and ownership checks are enforced in server-side BFF routes
 * and the Commerce API.
 */
export function middleware(_request: NextRequest) {
  const response = NextResponse.next();
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-Frame-Options", "DENY");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images/).*)"],
};
