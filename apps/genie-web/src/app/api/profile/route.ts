import { assertSameOrigin, bffErrorResponse, noStoreJson, readBoundedJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import { updateProfileSchema, type ZuviProfile, type ZuviUser } from "@/lib/schemas/account";

interface UpstreamGetProfile {
  success: true;
  user: ZuviUser;
  profile: ZuviProfile;
}

interface UpstreamUpdateProfile {
  success: true;
  profile: ZuviProfile;
}

export async function GET() {
  try {
    const result = await commerceBffRequest<UpstreamGetProfile>("/api/profile", {
      method: "GET",
      requiresAuth: true,
    });
    return noStoreJson({
      success: true,
      user: result.user,
      profile: result.profile,
    });
  } catch (error) {
    return bffErrorResponse(error, "Unable to load your profile.");
  }
}

export async function PATCH(request: Request) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  const bodyResult = await readBoundedJson(request);
  if (!bodyResult.ok) return bodyResult.response;

  const parsed = updateProfileSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, "Invalid profile update.");
  }

  try {
    const result = await commerceBffRequest<UpstreamUpdateProfile>("/api/profile", {
      method: "PATCH",
      body: parsed.data,
      requiresAuth: true,
    });
    return noStoreJson({
      success: true,
      profile: result.profile,
    });
  } catch (error) {
    return bffErrorResponse(error, "Unable to save your profile.");
  }
}
