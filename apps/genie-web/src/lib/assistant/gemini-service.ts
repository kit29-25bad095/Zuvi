import {
  GoogleGenAI,
  type Content,
  type FunctionDeclaration,
  type Part,
} from "@google/genai";
import { AssistantError } from "./schemas";
import { sanitizeAssistantText } from "./sanitizer";

export interface GeminiToolCall {
  readonly id?: string;
  readonly name: string;
  readonly args: unknown;
}

export interface GeminiTurnResult {
  readonly text: string;
  readonly functionCalls: readonly GeminiToolCall[];
  readonly rawModelParts?: readonly Part[];
}

export interface GeminiGenerateInput {
  readonly model: string;
  readonly systemInstruction: string;
  readonly contents: Content[];
  readonly functionDeclarations: readonly FunctionDeclaration[];
  readonly timeoutMs: number;
  readonly signal?: AbortSignal;
}

export interface GeminiModelClient {
  generateTurn(input: GeminiGenerateInput): Promise<GeminiTurnResult>;
}

function mapGeminiError(error: unknown): AssistantError {
  if (error instanceof AssistantError) {
    return error;
  }

  const errObj =
    typeof error === "object" && error !== null
      ? (error as { status?: unknown; code?: unknown; message?: unknown; name?: unknown })
      : {};
  const status =
    typeof errObj.status === "number"
      ? errObj.status
      : typeof errObj.code === "number"
        ? errObj.code
        : undefined;
  const rawMessage = typeof errObj.message === "string" ? errObj.message : String(error);
  const safeMessage = sanitizeAssistantText(rawMessage, 240);

  if (errObj.name === "AbortError" || /aborted|timed?\s*out/i.test(safeMessage)) {
    return new AssistantError(
      504,
      "GEMINI_TIMEOUT",
      "The AI assistant took too long to respond. Please try again."
    );
  }

  if (status === 429 || /rate\s*limit|quota|resource_exhausted/i.test(safeMessage)) {
    return new AssistantError(
      429,
      "GEMINI_RATE_LIMITED",
      "The AI assistant is temporarily busy (rate limit reached). Please wait a moment and try again."
    );
  }

  if (status === 401 || status === 403 || /api[_\s-]?key/i.test(safeMessage)) {
    return new AssistantError(
      503,
      "GEMINI_AUTH_ERROR",
      "The AI assistant configuration is currently unavailable. You can still browse restaurants, manage your cart, and check out normally."
    );
  }

  if (status === 404 || /model.*not\s+found/i.test(safeMessage)) {
    return new AssistantError(
      503,
      "GEMINI_MODEL_UNAVAILABLE",
      "The configured Gemini model is currently unavailable."
    );
  }

  return new AssistantError(
    503,
    "GEMINI_UNAVAILABLE",
    "The AI assistant is temporarily unavailable. You can continue using Discovery, Cart, Checkout, and My Orders directly."
  );
}

export function createGeminiModelClient(apiKey: string | undefined): GeminiModelClient {
  if (!apiKey || apiKey.trim().length === 0) {
    throw new AssistantError(
      503,
      "GEMINI_UNCONFIGURED",
      "Gemini AI is not configured on this server (missing GEMINI_API_KEY). Add GEMINI_API_KEY to your local server environment to enable conversational responses. Restaurant discovery, cart, OAE preview, checkout, and order tracking remain fully available."
    );
  }

  const ai = new GoogleGenAI({ apiKey: apiKey.trim(), apiVersion: "v1beta" });

  return {
    async generateTurn(input: GeminiGenerateInput): Promise<GeminiTurnResult> {
      const controller = new AbortController();
      let timedOut = false;
      const onAbort = () => controller.abort();
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, input.timeoutMs);
      input.signal?.addEventListener("abort", onAbort, { once: true });

      try {
        const generatePromise = ai.models.generateContent({
          model: input.model,
          contents: input.contents,
          config: {
            systemInstruction: input.systemInstruction,
            temperature: 0.2,
            tools: [
              {
                functionDeclarations: [...input.functionDeclarations],
              },
            ],
            abortSignal: controller.signal,
          },
        });

        const timeoutPromise = new Promise<never>((_, reject) => {
          controller.signal.addEventListener(
            "abort",
            () => {
              if (timedOut) {
                reject(
                  new AssistantError(
                    504,
                    "GEMINI_TIMEOUT",
                    "The AI assistant took too long to respond. Please try again."
                  )
                );
              } else {
                reject(
                  new AssistantError(499, "REQUEST_ABORTED", "The request was cancelled.")
                );
              }
            },
            { once: true }
          );
        });

        const response = await Promise.race([generatePromise, timeoutPromise]);

        if (!response || typeof response !== "object") {
          throw new AssistantError(
            502,
            "GEMINI_INVALID_RESPONSE",
            "Received an invalid response from Gemini."
          );
        }

        const rawModelParts = response.candidates?.[0]?.content?.parts;
        const rawCalls = Array.isArray(response.functionCalls)
          ? response.functionCalls
          : [];
        const functionCalls: GeminiToolCall[] = rawCalls.map((call) => ({
          id: typeof call.id === "string" ? call.id : undefined,
          name: typeof call.name === "string" ? call.name : "",
          args: call.args,
        }));

        const textFromParts = Array.isArray(rawModelParts)
          ? rawModelParts
              .map((part) => (typeof part.text === "string" ? part.text : ""))
              .join("")
          : "";
        const text =
          textFromParts.length > 0
            ? textFromParts
            : functionCalls.length === 0 && typeof response.text === "string"
              ? response.text
              : "";
        return {
          text,
          functionCalls,
          ...(Array.isArray(rawModelParts) && rawModelParts.length > 0
            ? { rawModelParts }
            : {}),
        };
      } catch (error) {
        if (timedOut) {
          throw new AssistantError(
            504,
            "GEMINI_TIMEOUT",
            "The AI assistant took too long to respond. Please try again."
          );
        }
        throw mapGeminiError(error);
      } finally {
        clearTimeout(timer);
        input.signal?.removeEventListener("abort", onAbort);
      }
    },
  };
}
