import "server-only";
import { getServerConfig } from "@/lib/config";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const ASSISTANT_GEMINI_TIMEOUT_MS = 35_000;
export const ASSISTANT_MCP_TIMEOUT_MS = 12_000;
export const ASSISTANT_MAX_TOOL_CALLS = 5;
export const ASSISTANT_MAX_MODEL_ROUNDS = 4;

export interface AssistantConfig {
  readonly geminiApiKey: string | undefined;
  readonly geminiModel: string;
  readonly mcpServerUrl: string;
  readonly commerceApiUrl: string;
  readonly geminiTimeoutMs: number;
  readonly mcpTimeoutMs: number;
  readonly maxToolCalls: number;
  readonly maxModelRounds: number;
}

const MODEL_ID_RE = /^[a-zA-Z0-9._-]+$/;

/**
 * Reads server-only configuration for the conversational assistant.
 * Never exposes or logs GEMINI_API_KEY.
 */
export function getAssistantConfig(): AssistantConfig {
  const base = getServerConfig();
  const rawKey = process.env.GEMINI_API_KEY?.trim();
  const rawModel = process.env.GEMINI_MODEL?.trim();
  const geminiModel =
    rawModel && MODEL_ID_RE.test(rawModel) ? rawModel : DEFAULT_GEMINI_MODEL;

  return {
    geminiApiKey: rawKey && rawKey.length > 0 ? rawKey : undefined,
    geminiModel,
    mcpServerUrl: base.mcpServerUrl,
    commerceApiUrl: base.commerceApiUrl,
    geminiTimeoutMs: ASSISTANT_GEMINI_TIMEOUT_MS,
    mcpTimeoutMs: ASSISTANT_MCP_TIMEOUT_MS,
    maxToolCalls: ASSISTANT_MAX_TOOL_CALLS,
    maxModelRounds: ASSISTANT_MAX_MODEL_ROUNDS,
  };
}
