"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Lock,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User,
  Wrench,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Surface } from "@/components/ui/Surface";
import type {
  AssistantChatMessage,
  AssistantChatResponse,
  AssistantStatusResponse,
} from "@/lib/assistant/schemas";
import { AssistantMarkdown } from "./AssistantMarkdown";
import { AssistantResultCards } from "./AssistantResultCards";

const EXAMPLE_PROMPTS: ReadonlyArray<string> = [
  "Find good South Indian restaurants in Bengaluru.",
  "I want Jain food under ₹500.",
  "Show my cart.",
  "Check whether my order satisfies my preferences.",
];

const MAX_MESSAGE_LENGTH = 1500;

export function AssistantView() {
  const { status: authStatus, profile } = useAuth();
  const [assistantStatus, setAssistantStatus] = useState<AssistantStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<AssistantChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const res = await fetch("/api/assistant/status", {
        method: "GET",
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as AssistantStatusResponse;
        setAssistantStatus(data);
      }
    } catch {
      // Keep banner graceful if status check fails
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus, authStatus]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, sending]);

  async function sendMessage(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;
    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      setErrorMessage(`Messages must be ${MAX_MESSAGE_LENGTH} characters or fewer.`);
      return;
    }

    setErrorMessage(null);
    setLastFailedPrompt(null);
    setSending(true);
    setInput("");

    const userMsg: AssistantChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          message: trimmed,
          ...(conversationId ? { conversationId } : {}),
        }),
      });

      const data = (await res.json()) as Partial<AssistantChatResponse> & {
        success?: boolean;
        error?: string;
        message?: string;
      };

      if (!res.ok || data.success !== true || !data.message) {
        const errText =
          typeof data.message === "string"
            ? data.message
            : "The assistant could not complete your request.";
        setErrorMessage(errText);
        setLastFailedPrompt(trimmed);
        return;
      }

      if (typeof data.conversationId === "string") {
        setConversationId(data.conversationId);
      }
      setMessages((prev) => [...prev, data.message!]);
    } catch {
      setErrorMessage(
        "Could not reach the Zuvi assistant service. Please check your connection and try again."
      );
      setLastFailedPrompt(trimmed);
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(input);
    }
  }

  function handleNewConversation() {
    setConversationId(undefined);
    setMessages([]);
    setErrorMessage(null);
    setLastFailedPrompt(null);
  }

  const geminiReady = assistantStatus?.geminiConfigured === true;

  return (
    <div className="mx-auto max-w-4xl px-5 py-8 sm:px-8 sm:py-10">
      {/* Editorial Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 rounded-full bg-coral-soft px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-coral-deep">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Conversational Ordering
          </p>
          <h1 className="mt-3 font-display text-3xl font-medium tracking-[-0.025em] text-ink sm:text-[2.6rem]">
            Ask Zuvi
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-secondary sm:text-[15px]">
            Explore real restaurants, check menus, manage your cart, and run Order
            Assurance checks in plain language. Consequential actions always wait
            for your explicit approval.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {messages.length > 0 ? (
            <Button variant="secondary" size="sm" onClick={handleNewConversation}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              New chat
            </Button>
          ) : null}
          <span
            title={
              geminiReady && assistantStatus?.model
                ? `Powered by Gemini (${assistantStatus.model})`
                : "AI assistant configuration pending on the server"
            }
            className="inline-flex shrink-0"
          >
            <Badge variant={geminiReady ? "pass" : "uncertain"}>
              {statusLoading
                ? "Checking AI…"
                : geminiReady
                  ? "AI assistant ready"
                  : "AI setup pending"}
            </Badge>
          </span>
        </div>
      </div>

      {/* Explicit Configuration Notice when GEMINI_API_KEY is absent */}
      {!statusLoading && !geminiReady ? (
        <Surface
          tone="sand"
          className="mt-6 border-uncertain-border bg-uncertain-bg/55 p-5"
          role="status"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-uncertain"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">
                Live Gemini responses are disabled in this environment
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                Set <code className="rounded bg-ivory px-1.5 py-0.5 font-mono">GEMINI_API_KEY</code>{" "}
                in your local server environment (and start the MCP server on port{" "}
                <code className="rounded bg-ivory px-1.5 py-0.5 font-mono">4100</code>) to enable
                conversational tool orchestration. The key is never exposed to the browser. All
                direct ordering flows remain fully available:
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  href="/restaurants"
                  className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-line-strong bg-card px-3 py-1.5 text-xs font-medium text-forest hover:bg-surface"
                >
                  Discover restaurants
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
                <Link
                  href="/cart"
                  className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-line-strong bg-card px-3 py-1.5 text-xs font-medium text-forest hover:bg-surface"
                >
                  View cart
                </Link>
                <Link
                  href="/checkout"
                  className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-line-strong bg-card px-3 py-1.5 text-xs font-medium text-forest hover:bg-surface"
                >
                  Checkout &amp; OAP
                </Link>
                <Link
                  href="/orders"
                  className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-line-strong bg-card px-3 py-1.5 text-xs font-medium text-forest hover:bg-surface"
                >
                  My Orders
                </Link>
              </div>
            </div>
          </div>
        </Surface>
      ) : null}

      {/* Sign-in Gate for Isolated User Conversations */}
      {authStatus === "unauthenticated" ? (
        <Surface tone="card" className="mt-6 p-6 sm:p-7">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-coral/25 bg-coral-soft text-coral-deep">
                <Bot className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-xl font-medium text-ink">
                  Sign in to start a private assistant session
                </h2>
                <p className="mt-1 max-w-lg text-sm leading-relaxed text-ink-secondary">
                  Conversations stay isolated per account so Zuvi can check your saved
                  diet, allergens, cart, and Order Assurance Passport safely.
                </p>
              </div>
            </div>
            <Link
              href="/login?next=/assistant"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full bg-coral-deep px-5 text-sm font-semibold text-card shadow-[var(--shadow-soft)] transition-colors hover:bg-coral-hover"
            >
              Sign in
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-5 border-t border-line pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              What you can ask once signed in
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {EXAMPLE_PROMPTS.map((prompt) => (
                <div
                  key={prompt}
                  className="rounded-[var(--radius-md)] border border-line bg-ivory px-3.5 py-2.5 text-xs font-medium text-ink-secondary"
                >
                  “{prompt}”
                </div>
              ))}
            </div>
          </div>
        </Surface>
      ) : null}

      {/* Active Safety Boundary Summary */}
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-line bg-card p-4 text-xs shadow-[var(--shadow-soft)]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-pass" aria-hidden="true" />
          <div>
            <p className="font-semibold text-ink">6 autonomous MCP tools enabled</p>
            <p className="mt-0.5 text-ink-secondary">
              search_restaurants, get_menu, add_to_cart, view_cart, preview_order, track_order
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-coral/35 bg-coral-soft/75 p-4 text-xs shadow-[var(--shadow-soft)]">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-coral-deep" aria-hidden="true" />
          <div>
            <p className="font-semibold text-ink">Explicit human approval enforced</p>
            <p className="mt-0.5 text-ink-secondary">
              <strong>place_order</strong> and <strong>cancel_order</strong> are structurally
              blocked from autonomous AI execution.
            </p>
          </div>
        </div>
      </div>

      {/* Saved Dietary Context Strip */}
      {authStatus === "authenticated" && profile ? (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-[var(--radius-sm)] border border-line bg-surface/65 px-4 py-2.5 text-xs text-ink-secondary">
          <span className="font-semibold text-ink">Active safety profile (read-only):</span>
          <Badge variant="neutral">Diet: {profile.diet}</Badge>
          <Badge variant="neutral">
            Allergens: {profile.allergens.length > 0 ? profile.allergens.join(", ") : "None"}
          </Badge>
          {profile.defaultBudget ? (
            <Badge variant="neutral">Budget ≤ ₹{profile.defaultBudget}</Badge>
          ) : null}
          <Link href="/preferences" className="ml-auto font-medium text-forest hover:underline">
            Edit preferences
          </Link>
        </div>
      ) : null}

      {/* Conversation Container — shown when signed in or loading session to avoid redundant unauth crowding */}
      {authStatus !== "unauthenticated" ? (
      <Surface tone="card" padded={false} className="mt-6 overflow-hidden border-line-strong">
        <div
          className="min-h-[340px] max-h-[60vh] space-y-5 overflow-x-hidden overflow-y-auto px-4 py-5 sm:px-6 sm:py-6"
          aria-live="polite"
          aria-label="Conversation messages"
        >
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full border border-line-strong bg-surface text-forest">
                <Bot className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="mt-4 font-display text-2xl font-medium text-ink">
                What would you like to eat today?
              </h2>
              <p className="mt-2 max-w-md text-sm text-ink-secondary">
                Try asking for a cuisine, budget, or dietary check. All prices,
                dishes, and safety statuses come directly from Zuvi&apos;s backend.
              </p>

              <div className="mt-6 grid w-full max-w-xl gap-2.5 sm:grid-cols-2">
                {EXAMPLE_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={authStatus !== "authenticated" || sending}
                    onClick={() => void sendMessage(prompt)}
                    className="min-h-[44px] rounded-[var(--radius-md)] border border-line bg-ivory px-4 py-3 text-left text-xs font-semibold text-ink transition-all hover:border-coral/45 hover:bg-coral-soft/60 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    “{prompt}”
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {msg.role === "assistant" ? (
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-coral/25 bg-coral-soft text-coral-deep">
                    <Bot className="h-4 w-4" aria-hidden="true" />
                  </div>
                ) : null}

                <div
                  className={`min-w-0 overflow-hidden break-words ${
                    msg.role === "user"
                      ? "max-w-[85%] rounded-[var(--radius-lg)] rounded-tr-sm bg-cocoa px-4 py-3 text-sm text-card shadow-[var(--shadow-soft)] sm:max-w-[82%]"
                      : "flex-1 max-w-full rounded-[var(--radius-lg)] rounded-tl-sm border border-line bg-ivory/75 px-3.5 py-3 text-sm text-ink sm:px-4 sm:py-3.5"
                  }`}
                >
                  {msg.role === "assistant" ? (
                    <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                      <span className="font-bold text-coral-deep">AI explanation</span>
                      {msg.modelLabel ? <span>· {msg.modelLabel}</span> : null}
                    </div>
                  ) : null}

                  {msg.role === "assistant" ? (
                    <AssistantMarkdown content={msg.content} />
                  ) : (
                    <p className="whitespace-pre-wrap break-words leading-relaxed">{msg.content}</p>
                  )}

                  {msg.role === "assistant" && msg.toolExecutions && msg.toolExecutions.length > 0 ? (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {msg.toolExecutions.map((tool, idx) => (
                        <span
                          key={`${tool.toolName}-${idx}`}
                          title={tool.summary}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                            tool.status === "success"
                              ? "border-pass-border bg-pass-bg text-pass"
                              : tool.status === "blocked"
                                ? "border-block-border bg-block-bg text-block"
                                : "border-uncertain-border bg-uncertain-bg text-uncertain"
                          }`}
                        >
                          {tool.status === "success" ? (
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          ) : tool.status === "blocked" ? (
                            <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <XCircle className="h-3 w-3" aria-hidden="true" />
                          )}
                          <Wrench className="h-2.5 w-2.5 opacity-70" aria-hidden="true" />
                          <span>{tool.toolName}</span>
                        </span>
                      ))}
                    </div>
                  ) : null}

                  {msg.role === "assistant" && msg.safetyNotices && msg.safetyNotices.length > 0 ? (
                    <div className="mt-3 space-y-1.5">
                      {msg.safetyNotices.map((notice, idx) => (
                        <div
                          key={`${notice.code}-${idx}`}
                          className={`flex items-start gap-2 rounded-[var(--radius-sm)] border px-3 py-2 text-xs ${
                            notice.level === "blocked"
                              ? "border-block-border bg-block-bg/80 text-block"
                              : notice.level === "warning"
                                ? "border-uncertain-border bg-uncertain-bg/80 text-uncertain"
                                : "border-line bg-ivory text-ink-secondary"
                          }`}
                        >
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{notice.message}</span>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {msg.role === "assistant" && msg.cards && msg.cards.length > 0 ? (
                    <AssistantResultCards cards={msg.cards} />
                  ) : null}
                </div>

                {msg.role === "user" ? (
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-cocoa/20 bg-surface text-cocoa">
                    <User className="h-4 w-4" aria-hidden="true" />
                  </div>
                ) : null}
              </div>
            ))
          )}

          {sending ? (
            <div className="flex items-center gap-3 text-sm text-ink-secondary">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-forest">
                <Bot className="h-4 w-4 animate-pulse" aria-hidden="true" />
              </div>
              <span className="rounded-[var(--radius-sm)] border border-line bg-ivory px-3.5 py-2 text-xs">
                Thinking and checking Zuvi&apos;s MCP tools…
              </span>
            </div>
          ) : null}

          <div ref={endRef} />
        </div>

        {/* Error & Retry Bar */}
        {errorMessage ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 border-t border-block-border bg-block-bg/75 px-5 py-3 text-xs text-block"
          >
            <span>{errorMessage}</span>
            {lastFailedPrompt ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void sendMessage(lastFailedPrompt)}
                disabled={sending}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </Button>
            ) : null}
          </div>
        ) : null}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="border-t border-line bg-ivory p-4"
        >
          <label htmlFor="assistant-input" className="sr-only">
            Message Zuvi assistant
          </label>
          <div className="flex items-end gap-2.5">
            <textarea
              id="assistant-input"
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              maxLength={MAX_MESSAGE_LENGTH}
              disabled={authStatus !== "authenticated" || sending}
              placeholder={
                authStatus === "authenticated"
                  ? "Ask about food, allergens, or your cart…"
                  : "Sign in to chat with Zuvi…"
              }
              className="min-h-[52px] flex-1 resize-none rounded-[var(--radius-md)] border border-line-strong bg-card px-3.5 py-2.5 text-sm leading-snug text-ink placeholder:text-ink-muted focus:border-coral-deep focus:outline-none disabled:cursor-not-allowed disabled:bg-surface sm:px-4"
            />
            <Button
              type="submit"
              variant="primary"
              disabled={authStatus !== "authenticated" || sending || input.trim().length === 0}
              aria-label="Send message"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Send</span>
            </Button>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
            <span>
              Enter to send · Shift+Enter for new line · Session memory (resets on restart)
            </span>
            <span>
              {input.length}/{MAX_MESSAGE_LENGTH}
            </span>
          </div>
        </form>
      </Surface>
      ) : null}

      {/* Honest Disclaimer */}
      <p className="mt-4 text-center text-xs leading-relaxed text-ink-muted">
        AI explanations summarize verified MCP &amp; Commerce API responses. They are not
        medical advice, and missing allergen metadata never proves a dish is allergen-free.
        Orders can only be placed at <Link href="/checkout" className="underline hover:text-forest">/checkout</Link>{" "}
        or cancelled at <Link href="/orders" className="underline hover:text-forest">/orders</Link> by you explicitly.
      </p>
    </div>
  );
}
