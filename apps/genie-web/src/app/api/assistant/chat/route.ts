import {
  assertSameOrigin,
  bffErrorResponse,
  noStoreJson,
  readBoundedJson,
  validationErrorResponse,
} from "@/lib/bff-response";
import { CommerceBffError, commerceBffRequest } from "@/lib/commerce-bff";
import { getAssistantConfig } from "@/lib/assistant/config";
import { createGeminiModelClient } from "@/lib/assistant/gemini-service";
import { createMcpToolClient } from "@/lib/assistant/mcp-client";
import { orchestrateAssistantChat } from "@/lib/assistant/orchestrator";
import { AssistantError, assistantChatRequestSchema } from "@/lib/assistant/schemas";
import { getAssistantSessionStore } from "@/lib/assistant/session-store";
import type { ZuviProfile, ZuviUser } from "@/lib/schemas/account";
import { clearSessionCookie, getSessionToken } from "@/lib/session";

interface UpstreamMeResponse {
  success: true;
  user: ZuviUser;
  profile: ZuviProfile | null;
}

const MAX_CHAT_BODY_BYTES = 16 * 1024;

export async function POST(request: Request) {
  const csrfRejection = assertSameOrigin(request);
  if (csrfRejection) {
    return csrfRejection;
  }

  const token = await getSessionToken();
  if (!token) {
    return noStoreJson(
      {
        success: false,
        error: "AUTH_MISSING_TOKEN",
        message: "Please sign in to chat with the Zuvi ordering assistant.",
      },
      401
    );
  }

  const bodyResult = await readBoundedJson(request, MAX_CHAT_BODY_BYTES);
  if (!bodyResult.ok) {
    return bodyResult.response;
  }

  const parsed = assistantChatRequestSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, "Invalid assistant message payload.");
  }

  // Verify the session and load read-only user identity & dietary context.
  let me: UpstreamMeResponse;
  try {
    me = await commerceBffRequest<UpstreamMeResponse>("/api/auth/me", {
      method: "GET",
      requiresAuth: true,
      signal: request.signal,
    });
  } catch (error) {
    if (error instanceof CommerceBffError && error.status === 401) {
      await clearSessionCookie();
      return noStoreJson(
        {
          success: false,
          error: error.code,
          message: "Your session has expired. Please sign in again to continue.",
        },
        401
      );
    }
    return bffErrorResponse(error, "Unable to verify your session right now.");
  }

  const userId = me.user.id;
  const store = getAssistantSessionStore();
  const rate = store.checkRateLimit(userId);
  if (!rate.allowed) {
    return noStoreJson(
      {
        success: false,
        error: "RATE_LIMITED",
        message: `Too many requests. Please wait ${rate.retryAfterSeconds ?? 10} seconds and try again.`,
      },
      429
    );
  }

  const resolved = store.resolveConversation(userId, parsed.data.conversationId);
  if (resolved.crossUserDenied) {
    return noStoreJson(
      {
        success: false,
        error: "CONVERSATION_FORBIDDEN",
        message: "You do not have access to this conversation.",
      },
      403
    );
  }

  const config = getAssistantConfig();

  try {
    const geminiClient = createGeminiModelClient(config.geminiApiKey);
    const mcpClient = createMcpToolClient({
      endpointUrl: config.mcpServerUrl,
      authorization: `Bearer ${token}`,
      timeoutMs: config.mcpTimeoutMs,
    });

    const response = await orchestrateAssistantChat({
      userId,
      conversationId: resolved.conversationId,
      userMessage: parsed.data.message,
      history: resolved.history,
      safetyContext: me.profile
        ? {
            diet: me.profile.diet,
            allergens: me.profile.allergens,
            defaultBudget: me.profile.defaultBudget,
          }
        : undefined,
      model: config.geminiModel,
      maxToolCalls: config.maxToolCalls,
      maxModelRounds: config.maxModelRounds,
      geminiTimeoutMs: config.geminiTimeoutMs,
      geminiClient,
      mcpClient,
      signal: request.signal,
    });

    store.appendExchange(
      userId,
      resolved.conversationId,
      parsed.data.message,
      response.message.content
    );

    return noStoreJson(response);
  } catch (error) {
    if (error instanceof AssistantError) {
      if (error.status === 401) {
        await clearSessionCookie();
      }
      return noStoreJson(
        {
          success: false,
          error: error.code,
          message: error.message,
        },
        error.status
      );
    }

    return noStoreJson(
      {
        success: false,
        error: "ASSISTANT_ERROR",
        message: "The assistant could not complete your request right now.",
      },
      500
    );
  }
}
