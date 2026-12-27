import { noStoreJson } from "@/lib/bff-response";
import { CommerceBffError, commerceBffRequest } from "@/lib/commerce-bff";
import { getAssistantConfig } from "@/lib/assistant/config";
import {
  ALLOWED_ASSISTANT_TOOLS,
  RESTRICTED_ASSISTANT_TOOLS,
} from "@/lib/assistant/policy";
import type { AssistantStatusResponse } from "@/lib/assistant/schemas";
import type { ZuviProfile, ZuviUser } from "@/lib/schemas/account";
import { hasSessionCookie } from "@/lib/session";

export async function GET() {
  const config = getAssistantConfig();
  let authenticated = false;

  if (await hasSessionCookie()) {
    try {
      await commerceBffRequest<{ success: true; user: ZuviUser; profile: ZuviProfile | null }>(
        "/api/auth/me",
        {
          method: "GET",
          requiresAuth: true,
        }
      );
      authenticated = true;
    } catch (error) {
      if (!(error instanceof CommerceBffError && error.status === 401)) {
        authenticated = false;
      }
    }
  }

  const payload: AssistantStatusResponse = {
    success: true,
    geminiConfigured: Boolean(config.geminiApiKey),
    model: config.geminiModel,
    allowedTools: [...ALLOWED_ASSISTANT_TOOLS],
    restrictedTools: [...RESTRICTED_ASSISTANT_TOOLS],
    persistence: "session_memory",
    authenticated,
  };

  return noStoreJson(payload);
}
