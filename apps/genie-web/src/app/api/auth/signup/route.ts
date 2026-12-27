import { assertSameOrigin, bffErrorResponse, noStoreJson, readBoundedJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import { signupSchema, type ZuviProfile, type ZuviUser } from "@/lib/schemas/account";
import { DEFAULT_SESSION_MAX_AGE_SECONDS, setSessionCookie } from "@/lib/session";

interface UpstreamAuthResponse {
  success: true;
  token: string;
  expiresIn?: number;
  user: ZuviUser;
  profile: ZuviProfile | null;
}

export async function POST(request: Request) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  const bodyResult = await readBoundedJson(request);
  if (!bodyResult.ok) return bodyResult.response;

  const parsed = signupSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, "Invalid signup details.");
  }

  try {
    const result = await commerceBffRequest<UpstreamAuthResponse>("/api/auth/signup", {
      method: "POST",
      body: parsed.data,
      requiresAuth: false,
    });

    if (!result?.token || typeof result.token !== "string") {
      return noStoreJson(
        {
          success: false,
          error: "UPSTREAM_INVALID_RESPONSE",
          message: "Authentication service did not issue a session.",
        },
        502
      );
    }

    const maxAge =
      typeof result.expiresIn === "number" && Number.isFinite(result.expiresIn) && result.expiresIn > 0
        ? Math.floor(result.expiresIn)
        : DEFAULT_SESSION_MAX_AGE_SECONDS;

    await setSessionCookie(result.token, maxAge);

    // Never return the JWT token to the browser.
    return noStoreJson(
      {
        success: true,
        user: result.user,
        profile: result.profile,
      },
      201
    );
  } catch (error) {
    return bffErrorResponse(error, "Unable to create your account right now.");
  }
}
