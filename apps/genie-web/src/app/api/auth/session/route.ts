import { bffErrorResponse, noStoreJson } from "@/lib/bff-response";
import { CommerceBffError, commerceBffRequest } from "@/lib/commerce-bff";
import type { ZuviProfile, ZuviUser } from "@/lib/schemas/account";
import { clearSessionCookie, hasSessionCookie } from "@/lib/session";

interface UpstreamMeResponse {
  success: true;
  user: ZuviUser;
  profile: ZuviProfile | null;
}

export async function GET() {
  const hasCookie = await hasSessionCookie();
  if (!hasCookie) {
    return noStoreJson({
      success: true,
      authenticated: false,
      user: null,
      profile: null,
    });
  }

  try {
    const result = await commerceBffRequest<UpstreamMeResponse>("/api/auth/me", {
      method: "GET",
      requiresAuth: true,
    });

    return noStoreJson({
      success: true,
      authenticated: true,
      user: result.user,
      profile: result.profile,
    });
  } catch (error) {
    if (error instanceof CommerceBffError && error.status === 401) {
      await clearSessionCookie();
      return noStoreJson({
        success: true,
        authenticated: false,
        user: null,
        profile: null,
        reason: error.code,
      });
    }

    return bffErrorResponse(error, "Unable to verify your session right now.");
  }
}
