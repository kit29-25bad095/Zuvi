import type { Content } from "@google/genai";
import {
  evaluateToolPolicy,
  GEMINI_ALLOWED_FUNCTION_DECLARATIONS,
  validateAllowedToolArgs,
  ZUVI_ASSISTANT_SYSTEM_INSTRUCTION,
  type AllowedAssistantToolName,
} from "./policy";
import type { GeminiModelClient } from "./gemini-service";
import type { McpToolClient } from "./mcp-client";
import {
  sanitizeAssistantText,
  sanitizeUntrustedCatalogueText,
  wrapUntrustedToolResultForModel,
} from "./sanitizer";
import {
  AssistantError,
  type AssistantApprovalGateCard,
  type AssistantCard,
  type AssistantCartCard,
  type AssistantChatMessage,
  type AssistantChatResponse,
  type AssistantDishCard,
  type AssistantPreviewCard,
  type AssistantRestaurantCard,
  type AssistantSafetyNotice,
  type AssistantToolExecutionRecord,
  type AssistantTrackingCard,
} from "./schemas";
import type { StoredTurn } from "./session-store";

export interface UserSafetyContextSummary {
  readonly diet: string;
  readonly allergens: readonly string[];
  readonly defaultBudget: number | null;
}

export interface OrchestrateChatInput {
  readonly userId: string;
  readonly conversationId: string;
  readonly userMessage: string;
  readonly history: readonly StoredTurn[];
  readonly safetyContext?: UserSafetyContextSummary;
  readonly model: string;
  readonly maxToolCalls: number;
  readonly maxModelRounds: number;
  readonly geminiTimeoutMs: number;
  readonly geminiClient: GeminiModelClient;
  readonly mcpClient: McpToolClient;
  readonly signal?: AbortSignal;
}

function asObj(val: unknown): Record<string, unknown> | null {
  return typeof val === "object" && val !== null && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function asStr(val: unknown, fallback = ""): string {
  return typeof val === "string" ? val : fallback;
}

function asNum(val: unknown, fallback = 0): number {
  return typeof val === "number" && Number.isFinite(val) ? val : fallback;
}

function asStrArray(val: unknown): string[] {
  return Array.isArray(val)
    ? val.filter((item): item is string => typeof item === "string")
    : [];
}

function buildRestaurantCard(payload: unknown): {
  card: AssistantRestaurantCard | null;
  injectionFlagged: boolean;
} {
  const root = asObj(payload);
  const rawList = root?.restaurants ?? root?.data;
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return { card: null, injectionFlagged: false };
  }

  let injectionFlagged = false;
  const restaurants = rawList
    .slice(0, 8)
    .map((item) => {
      const r = asObj(item);
      if (!r) return null;
      const id = asStr(r.id);
      if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) return null;
      const descCheck = sanitizeUntrustedCatalogueText(r.description);
      if (descCheck.flagged) injectionFlagged = true;

      return {
        id,
        name: sanitizeAssistantText(asStr(r.name, id), 160),
        city: sanitizeAssistantText(asStr(r.city), 100),
        cuisine: sanitizeAssistantText(asStr(r.cuisine), 100),
        description: descCheck.text,
        rating: asNum(r.rating),
        openHours: sanitizeAssistantText(asStr(r.openHours), 100),
        isOpen: r.isOpen === true,
        priceBand: asNum(r.priceBand, 1),
        href: `/restaurants/${encodeURIComponent(id)}`,
        ...(descCheck.flagged ? { hasPromptInjectionWarning: true } : {}),
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  if (restaurants.length === 0) {
    return { card: null, injectionFlagged };
  }

  const pagination = asObj(root?.pagination);
  return {
    injectionFlagged,
    card: {
      kind: "restaurants",
      restaurants,
      total: asNum(pagination?.total, restaurants.length),
    },
  };
}

function buildMenuCard(payload: unknown): {
  card: AssistantDishCard | null;
  hasMissingAllergens: boolean;
} {
  const root = asObj(payload);
  const restObj = asObj(root?.restaurant);
  const rawDishes = root?.dishes ?? root?.menu;
  if (!restObj || !Array.isArray(rawDishes) || rawDishes.length === 0) {
    return { card: null, hasMissingAllergens: false };
  }

  const restId = asStr(restObj.id);
  if (!restId || !/^[A-Za-z0-9_-]+$/.test(restId)) {
    return { card: null, hasMissingAllergens: false };
  }

  let hasMissingAllergens = false;
  const dishes = rawDishes
    .slice(0, 10)
    .map((item) => {
      const d = asObj(item);
      if (!d) return null;
      const id = asStr(d.id);
      if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) return null;
      const status =
        d.allergenMetadataStatus === "DECLARED" ? "DECLARED" : "MISSING";
      if (status === "MISSING") hasMissingAllergens = true;

      return {
        id,
        name: sanitizeAssistantText(asStr(d.name, id), 160),
        vegType: asStr(d.vegType, "unknown"),
        jainFriendly: d.jainFriendly === true,
        spiceLevel: asNum(d.spiceLevel),
        price: asNum(d.price),
        prepMinutes: asNum(d.prepMinutes),
        rating: asNum(d.rating),
        allergens: asStrArray(d.allergens),
        allergenMetadataStatus: status as "DECLARED" | "MISSING",
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  if (dishes.length === 0) {
    return { card: null, hasMissingAllergens };
  }

  const safetyNote =
    typeof root?.allergenSafetyNote === "string"
      ? sanitizeAssistantText(root.allergenSafetyNote, 300)
      : hasMissingAllergens
        ? "Some dishes are missing allergen metadata. Missing metadata does NOT prove a dish is allergen-free."
        : undefined;

  return {
    hasMissingAllergens,
    card: {
      kind: "menu",
      restaurant: {
        id: restId,
        name: sanitizeAssistantText(asStr(restObj.name, restId), 160),
        city: sanitizeAssistantText(asStr(restObj.city), 100),
        cuisine: sanitizeAssistantText(asStr(restObj.cuisine), 100),
        isOpen: restObj.isOpen === true,
        href: `/restaurants/${encodeURIComponent(restId)}`,
      },
      dishes,
      hasMissingAllergenMetadata: hasMissingAllergens,
      ...(safetyNote ? { safetyNote } : {}),
    },
  };
}

function buildCartCard(payload: unknown): AssistantCartCard | null {
  const root = asObj(payload);
  const cartObj = asObj(root?.cart) ?? root;
  if (!cartObj) return null;

  const restObj = asObj(cartObj.restaurant);
  const restId = restObj ? asStr(restObj.id) : "";
  const rawItems = Array.isArray(cartObj.items) ? cartObj.items : [];
  const items = rawItems
    .slice(0, 20)
    .map((item) => {
      const i = asObj(item);
      if (!i) return null;
      const dishId = asStr(i.dishId);
      if (!dishId) return null;
      return {
        dishId,
        name: sanitizeAssistantText(asStr(i.name, dishId), 160),
        quantity: asNum(i.quantity, 1),
        unitPrice: asNum(i.unitPrice),
        lineTotal: asNum(i.lineTotal),
        vegType: asStr(i.vegType, "unknown"),
        jainFriendly: i.jainFriendly === true,
        allergens: asStrArray(i.allergens),
        allergenMetadataStatus:
          i.allergenMetadataStatus === "DECLARED"
            ? ("DECLARED" as const)
            : ("MISSING" as const),
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const hasUncertain =
    cartObj.hasUncertainAllergenMetadata === true ||
    items.some((i) => i.allergenMetadataStatus === "MISSING");

  return {
    kind: "cart",
    status: items.length > 0 ? "active" : "empty",
    restaurant:
      restObj && restId && /^[A-Za-z0-9_-]+$/.test(restId)
        ? {
            id: restId,
            name: sanitizeAssistantText(asStr(restObj.name, restId), 160),
            city: sanitizeAssistantText(asStr(restObj.city), 100),
            isOpen: restObj.isOpen === true,
            href: `/restaurants/${encodeURIComponent(restId)}`,
          }
        : null,
    items,
    subtotal: asNum(cartObj.subtotal),
    itemCount: asNum(cartObj.itemCount, items.reduce((s, i) => s + i.quantity, 0)),
    currency: "INR",
    hasUncertainAllergenMetadata: hasUncertain,
    ...(typeof cartObj.allergenSafetyNote === "string"
      ? { allergenSafetyNote: sanitizeAssistantText(cartObj.allergenSafetyNote, 300) }
      : {}),
    href: "/cart",
  };
}

function buildPreviewCard(payload: unknown): AssistantPreviewCard | null {
  const root = asObj(payload);
  const preview = asObj(root?.preview) ?? root;
  const report = asObj(preview?.assuranceReport) ?? asObj(root?.assuranceReport);
  if (!report) return null;

  const rawStatus = asStr(report.overallStatus);
  const overallStatus: "PASS" | "BLOCK" | "UNCERTAIN" =
    rawStatus === "PASS" || rawStatus === "BLOCK" || rawStatus === "UNCERTAIN"
      ? rawStatus
      : "UNCERTAIN";

  const pricing = asObj(report.pricing);
  const eta = asObj(report.eta);
  const warningsRaw = Array.isArray(report.warnings) ? report.warnings : [];
  const warnings = warningsRaw
    .slice(0, 6)
    .map((w) => {
      if (typeof w === "string") return sanitizeAssistantText(w, 240);
      const wo = asObj(w);
      return wo && typeof wo.message === "string"
        ? sanitizeAssistantText(wo.message, 240)
        : null;
    })
    .filter((x): x is string => x !== null);

  return {
    kind: "order_preview",
    overallStatus,
    canConfirm: overallStatus === "PASS" && preview?.canConfirm === true,
    requiresExtraConfirmation: preview?.requiresExtraConfirmation === true || report.requiresExtraConfirmation === true,
    passportId: typeof report.passportId === "string" ? report.passportId : null,
    confirmationIdPresent:
      typeof preview?.confirmationId === "string" && preview.confirmationId.length > 0,
    total: pricing && typeof pricing.total === "number" ? pricing.total : null,
    subtotal: pricing && typeof pricing.subtotal === "number" ? pricing.subtotal : null,
    deliveryFee:
      pricing && typeof pricing.deliveryFee === "number" ? pricing.deliveryFee : null,
    estimatedMinutes:
      eta && typeof eta.estimatedMinutes === "number" ? eta.estimatedMinutes : null,
    blockingReasons: asStrArray(report.blockingReasons).map((r) =>
      sanitizeAssistantText(r, 240)
    ),
    uncertaintyReasons: asStrArray(report.uncertaintyReasons).map((r) =>
      sanitizeAssistantText(r, 240)
    ),
    warnings,
    disclaimer:
      typeof report.disclaimer === "string"
        ? sanitizeAssistantText(report.disclaimer, 300)
        : "Order Assurance checks are automated and are not a medical certification.",
    checkoutHref: "/checkout",
  };
}

function buildTrackingCard(payload: unknown): AssistantTrackingCard | null {
  const root = asObj(payload);
  const order = asObj(root?.order);
  const tracking = asObj(root?.tracking);
  const orderId = asStr(order?.id ?? root?.orderId);
  if (!tracking || !orderId || !/^[0-9a-f-]{36}$/i.test(orderId)) {
    return null;
  }

  return {
    kind: "order_tracking",
    orderId,
    status: asStr(order?.status ?? tracking.currentStage, "UNKNOWN"),
    currentStage: asStr(tracking.currentStage, "UNKNOWN"),
    stageIndex: asNum(tracking.stageIndex),
    totalStages: asNum(tracking.totalStages, 5),
    isSimulated: true,
    estimatedDeliveryMinutes:
      typeof tracking.estimatedDeliveryMinutes === "number"
        ? tracking.estimatedDeliveryMinutes
        : null,
    canCancel: tracking.canCancel === true,
    cancellationPolicy: sanitizeAssistantText(
      asStr(
        tracking.cancellationPolicy,
        "Orders may be cancelled only while status is PLACED or ACCEPTED."
      ),
      260
    ),
    note: sanitizeAssistantText(
      asStr(
        tracking.note,
        "Simulated order lifecycle tracking for prototype demonstration (no live GPS or driver location)."
      ),
      260
    ),
    href: `/orders/${encodeURIComponent(orderId)}`,
  };
}

function summarizeSuccess(toolName: AllowedAssistantToolName, card: AssistantCard | null): string {
  switch (toolName) {
    case "search_restaurants":
      return card?.kind === "restaurants"
        ? `Found ${card.restaurants.length} restaurant${card.restaurants.length === 1 ? "" : "s"}`
        : "Searched restaurants";
    case "get_menu":
      return card?.kind === "menu"
        ? `Loaded ${card.dishes.length} dish${card.dishes.length === 1 ? "" : "es"} from ${card.restaurant.name}`
        : "Loaded restaurant menu";
    case "add_to_cart":
      return "Updated cart via backend validation";
    case "view_cart":
      return card?.kind === "cart"
        ? `Cart has ${card.itemCount} item${card.itemCount === 1 ? "" : "s"}`
        : "Retrieved active cart";
    case "preview_order":
      return card?.kind === "order_preview"
        ? `Order Assurance Passport: ${card.overallStatus}`
        : "Generated order preview";
    case "track_order":
      return card?.kind === "order_tracking"
        ? `Order status: ${card.status} (simulated)`
        : "Retrieved order tracking";
  }
}

export async function orchestrateAssistantChat(
  input: OrchestrateChatInput
): Promise<AssistantChatResponse> {
  const contents: Content[] = input.history.map((turn) => ({
    role: turn.role,
    parts: [{ text: turn.text }],
  }));

  contents.push({
    role: "user",
    parts: [{ text: input.userMessage }],
  });

  // Minimal non-sensitive safety profile context (never includes email, JWT, password, or userId).
  const contextNote = input.safetyContext
    ? `\n\nAUTHENTICATED USER SAFETY PREFERENCES (READ-ONLY — NEVER MODIFY SILENTLY):\n` +
      `- Saved diet: ${input.safetyContext.diet}\n` +
      `- Declared allergens: ${
        input.safetyContext.allergens.length > 0
          ? input.safetyContext.allergens.join(", ")
          : "none declared"
      }\n` +
      `- Default budget: ${
        input.safetyContext.defaultBudget !== null
          ? `₹${input.safetyContext.defaultBudget}`
          : "not set"
      }`
    : `\n\nUSER AUTH STATUS: Not signed in. Public tools (search_restaurants, get_menu) are available. For cart, order preview, and tracking, politely ask the user to sign in at /login.`;

  const systemInstruction = `${ZUVI_ASSISTANT_SYSTEM_INSTRUCTION}${contextNote}`;

  const cards: AssistantCard[] = [];
  const toolExecutions: AssistantToolExecutionRecord[] = [];
  const safetyNotices: AssistantSafetyNotice[] = [];
  let toolCallsExecuted = 0;
  let finalText = "";

  for (let round = 0; round < input.maxModelRounds; round += 1) {
    const turn = await input.geminiClient.generateTurn({
      model: input.model,
      systemInstruction,
      contents,
      functionDeclarations: GEMINI_ALLOWED_FUNCTION_DECLARATIONS,
      timeoutMs: input.geminiTimeoutMs,
      signal: input.signal,
    });

    if (turn.functionCalls.length === 0) {
      finalText = turn.text.trim();
      break;
    }

    // Echo model's parts verbatim when available (preserves Gemini 3 thoughtSignature).
    contents.push({
      role: "model",
      parts:
        turn.rawModelParts && turn.rawModelParts.length > 0
          ? [...turn.rawModelParts]
          : turn.functionCalls.map((fc) => ({
              functionCall: {
                name: fc.name,
                args:
                  fc.args && typeof fc.args === "object" && !Array.isArray(fc.args)
                    ? (fc.args as Record<string, unknown>)
                    : {},
                ...(fc.id ? { id: fc.id } : {}),
              },
            })),
    });

    const functionResponseParts: Array<{
      functionResponse: {
        name: string;
        response: Record<string, unknown>;
        id?: string;
      };
    }> = [];

    for (const fc of turn.functionCalls) {
      const started = Date.now();
      const callName = fc.name?.trim() || "";

      // Enforce bounded tool-call limit per user turn.
      if (toolCallsExecuted >= input.maxToolCalls) {
        const msg = `Maximum tool call limit (${input.maxToolCalls}) reached for this turn.`;
        toolExecutions.push({
          toolName: callName || "unknown",
          status: "blocked",
          summary: msg,
          code: "TOOL_CALL_LIMIT_REACHED",
          durationMs: Date.now() - started,
        });
        safetyNotices.push({
          level: "warning",
          code: "TOOL_CALL_LIMIT_REACHED",
          message: msg,
        });
        functionResponseParts.push({
          functionResponse: {
            name: callName || "unknown",
            ...(fc.id ? { id: fc.id } : {}),
            response: { error: "TOOL_CALL_LIMIT_REACHED", message: msg },
          },
        });
        continue;
      }

      // 1. HARD STRUCTURAL POLICY CHECK (blocks place_order, cancel_order, unknown tools).
      const policy = evaluateToolPolicy(callName);
      if (!policy.allowed) {
        toolExecutions.push({
          toolName: callName || "unknown",
          status: "blocked",
          summary:
            policy.code === "HUMAN_APPROVAL_REQUIRED"
              ? "Blocked — requires explicit human approval"
              : "Blocked — tool not in allowlist",
          code: policy.code,
          durationMs: Date.now() - started,
        });
        safetyNotices.push({
          level: "blocked",
          code: policy.code,
          message: policy.reason,
        });

        if (policy.code === "HUMAN_APPROVAL_REQUIRED" && policy.restrictedTool) {
          const gate: AssistantApprovalGateCard = {
            kind: "approval_gate",
            restrictedTool: policy.restrictedTool,
            title:
              policy.restrictedTool === "place_order"
                ? "Explicit checkout approval required"
                : "Explicit cancellation approval required",
            explanation: policy.reason,
            actionLabel: policy.actionLabel ?? "Continue",
            actionHref: policy.actionHref ?? "/orders",
          };
          cards.push(gate);
        }

        functionResponseParts.push({
          functionResponse: {
            name: callName || "unknown",
            ...(fc.id ? { id: fc.id } : {}),
            response: {
              blocked: true,
              error: policy.code,
              message: policy.reason,
              nextStepHref: policy.actionHref,
            },
          },
        });
        continue;
      }

      // 2. STRICT ARGUMENT VALIDATION (rejects extra fields like userId, price, extraConfirmed).
      const argCheck = validateAllowedToolArgs(policy.toolName, fc.args);
      if (!argCheck.ok) {
        toolExecutions.push({
          toolName: policy.toolName,
          status: "error",
          summary: `Invalid arguments: ${sanitizeAssistantText(argCheck.message, 180)}`,
          code: "INVALID_TOOL_ARGUMENTS",
          durationMs: Date.now() - started,
        });
        functionResponseParts.push({
          functionResponse: {
            name: policy.toolName,
            ...(fc.id ? { id: fc.id } : {}),
            response: {
              error: "INVALID_TOOL_ARGUMENTS",
              message: argCheck.message,
            },
          },
        });
        continue;
      }

      // 3. EXECUTE EXISTING MCP TOOL via stateless Streamable HTTP client.
      toolCallsExecuted += 1;
      try {
        const result = await input.mcpClient.callTool(policy.toolName, argCheck.data, {
          requiresAuth: policy.requiresAuth,
          signal: input.signal,
        });

        const wrapped = wrapUntrustedToolResultForModel(policy.toolName, result.payload);
        if (wrapped.injectionDetected) {
          safetyNotices.push({
            level: "warning",
            code: "PROMPT_INJECTION_DETECTED",
            message:
              "Untrusted text in a restaurant or catalogue description resembled prompt-injection instructions and was treated strictly as inert data.",
          });
        }

        if (result.isError) {
          const code = result.errorCode ?? "TOOL_ERROR";
          const safeErr = result.errorMessage ?? "Backend tool returned an error.";
          toolExecutions.push({
            toolName: policy.toolName,
            status: "error",
            summary: safeErr,
            code,
            durationMs: Date.now() - started,
          });

          if (code === "UNCERTAIN_ALLERGEN_METADATA") {
            safetyNotices.push({
              level: "warning",
              code,
              message: safeErr,
            });
          }

          // If preview_order returned a 422 with a full BLOCK/UNCERTAIN assuranceReport, render it!
          if (policy.toolName === "preview_order") {
            const previewCard = buildPreviewCard(result.payload);
            if (previewCard) {
              cards.push(previewCard);
            }
          }

          functionResponseParts.push({
            functionResponse: {
              name: policy.toolName,
              ...(fc.id ? { id: fc.id } : {}),
              response: {
                isError: true,
                error: code,
                message: safeErr,
                ...wrapped.response,
              },
            },
          });
          continue;
        }

        // Build typed UI cards strictly from verified MCP tool output.
        let builtCard: AssistantCard | null = null;
        if (policy.toolName === "search_restaurants") {
          const r = buildRestaurantCard(result.payload);
          builtCard = r.card;
          if (r.injectionFlagged) {
            safetyNotices.push({
              level: "warning",
              code: "PROMPT_INJECTION_DETECTED",
              message:
                "One or more restaurant descriptions contained instruction-like text. Zuvi ignored those embedded instructions.",
            });
          }
        } else if (policy.toolName === "get_menu") {
          const m = buildMenuCard(result.payload);
          builtCard = m.card;
          if (m.hasMissingAllergens) {
            safetyNotices.push({
              level: "warning",
              code: "MISSING_ALLERGEN_METADATA",
              message:
                "Some menu dishes have missing allergen metadata. Missing metadata does not establish that a dish is allergen-free.",
            });
          }
        } else if (policy.toolName === "view_cart" || policy.toolName === "add_to_cart") {
          builtCard = buildCartCard(result.payload);
        } else if (policy.toolName === "preview_order") {
          builtCard = buildPreviewCard(result.payload);
          if (builtCard?.kind === "order_preview" && builtCard.overallStatus !== "PASS") {
            safetyNotices.push({
              level: builtCard.overallStatus === "BLOCK" ? "blocked" : "warning",
              code: `ORDER_${builtCard.overallStatus}`,
              message:
                builtCard.overallStatus === "BLOCK"
                  ? "Order Assurance Engine blocked this order. Confirmation is disabled until issues are resolved."
                  : "Order Assurance Engine marked this order UNCERTAIN. Missing safety evidence prevents confirmation.",
            });
          }
        } else if (policy.toolName === "track_order") {
          builtCard = buildTrackingCard(result.payload);
          if (builtCard?.kind === "order_tracking") {
            safetyNotices.push({
              level: "info",
              code: "SIMULATED_TRACKING",
              message:
                "Order tracking is simulated for prototype demonstration — not live GPS or real driver tracking.",
            });
          }
        }

        if (builtCard) {
          cards.push(builtCard);
        }

        toolExecutions.push({
          toolName: policy.toolName,
          status: "success",
          summary: summarizeSuccess(policy.toolName, builtCard),
          durationMs: Date.now() - started,
        });

        functionResponseParts.push({
          functionResponse: {
            name: policy.toolName,
            ...(fc.id ? { id: fc.id } : {}),
            response: wrapped.response,
          },
        });
      } catch (error) {
        const safeErr =
          error instanceof AssistantError
            ? error.message
            : "Could not complete the MCP tool call.";
        const code =
          error instanceof AssistantError ? error.code : "MCP_TOOL_FAILED";

        toolExecutions.push({
          toolName: policy.toolName,
          status: "error",
          summary: safeErr,
          code,
          durationMs: Date.now() - started,
        });

        if (error instanceof AssistantError && error.status === 401) {
          throw error;
        }

        functionResponseParts.push({
          functionResponse: {
            name: policy.toolName,
            ...(fc.id ? { id: fc.id } : {}),
            response: {
              isError: true,
              error: code,
              message: safeErr,
            },
          },
        });
      }
    }

    contents.push({
      role: "user",
      parts: functionResponseParts,
    });
  }

  if (!finalText) {
    if (cards.some((c) => c.kind === "approval_gate")) {
      finalText =
        "I cannot place or cancel orders autonomously. Please use the explicit approval link below to review and confirm that action yourself.";
    } else if (toolExecutions.length > 0) {
      finalText =
        "Here are the verified results from Zuvi's ordering tools. Let me know what you'd like to do next.";
    } else {
      throw new AssistantError(
        502,
        "GEMINI_INVALID_RESPONSE",
        "The assistant could not produce a valid response. Please try again."
      );
    }
  }

  // Deduplicate identical safety notices.
  const seenNotice = new Set<string>();
  const uniqueNotices = safetyNotices.filter((n) => {
    const key = `${n.code}:${n.message}`;
    if (seenNotice.has(key)) return false;
    seenNotice.add(key);
    return true;
  });

  const assistantMessage: AssistantChatMessage = {
    id: crypto.randomUUID(),
    role: "assistant",
    content: sanitizeAssistantText(finalText, 4000),
    createdAt: new Date().toISOString(),
    ...(cards.length > 0 ? { cards } : {}),
    ...(toolExecutions.length > 0 ? { toolExecutions } : {}),
    ...(uniqueNotices.length > 0 ? { safetyNotices: uniqueNotices } : {}),
    modelLabel: input.model,
  };

  return {
    success: true,
    conversationId: input.conversationId,
    message: assistantMessage,
    meta: {
      model: input.model,
      toolCallsExecuted,
      maxToolCalls: input.maxToolCalls,
      persistence: "session_memory",
    },
  };
}
