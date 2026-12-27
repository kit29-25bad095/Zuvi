import crypto from "node:crypto";

/**
 * Session-scoped in-memory conversation store.
 *
 * NOTE (Architectural Limitation):
 * Conversations are stored in memory per authenticated `userId` rather than in
 * PostgreSQL, bounded by turn count, message count, and TTL. State resets on
 * server restart (requires single-instance deployment or a shared store to scale).
 */

export interface StoredTurn {
  readonly role: "user" | "model";
  readonly text: string;
  readonly createdAt: string;
}

interface ConversationRecord {
  readonly conversationId: string;
  readonly userId: string;
  readonly turns: StoredTurn[];
  createdAtMs: number;
  updatedAtMs: number;
}

const CONVERSATION_TTL_MS = 30 * 60 * 1000;
const MAX_TURNS_PER_CONVERSATION = 20;
const MAX_CONVERSATION_CHARS = 12_000;
const MAX_CONVERSATIONS_PER_USER = 5;
const MAX_TOTAL_CONVERSATIONS = 500;

const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 20;

export class AssistantSessionStore {
  private readonly conversations = new Map<string, ConversationRecord>();
  private readonly rateBuckets = new Map<string, number[]>();

  private pruneExpired(nowMs: number): void {
    for (const [id, record] of this.conversations.entries()) {
      if (nowMs - record.updatedAtMs > CONVERSATION_TTL_MS) {
        this.conversations.delete(id);
      }
    }
    for (const [userId, timestamps] of this.rateBuckets.entries()) {
      const fresh = timestamps.filter((ts) => nowMs - ts < RATE_LIMIT_WINDOW_MS);
      if (fresh.length === 0) {
        this.rateBuckets.delete(userId);
      } else {
        this.rateBuckets.set(userId, fresh);
      }
    }
  }

  private enforceCapacity(userId: string): void {
    const userRecords = [...this.conversations.values()]
      .filter((r) => r.userId === userId)
      .sort((a, b) => a.updatedAtMs - b.updatedAtMs);

    while (userRecords.length > MAX_CONVERSATIONS_PER_USER) {
      const oldest = userRecords.shift();
      if (oldest) this.conversations.delete(oldest.conversationId);
    }

    if (this.conversations.size > MAX_TOTAL_CONVERSATIONS) {
      const allSorted = [...this.conversations.values()].sort(
        (a, b) => a.updatedAtMs - b.updatedAtMs
      );
      while (this.conversations.size > MAX_TOTAL_CONVERSATIONS) {
        const oldest = allSorted.shift();
        if (oldest) this.conversations.delete(oldest.conversationId);
      }
    }
  }

  /**
   * Resolves an existing conversation ONLY if it belongs to `userId`.
   * If `conversationId` belongs to a different user, returns a brand-new isolated
   * conversation ID and flags `accessDenied: true` so the caller can return 403/404.
   */
  public resolveConversation(
    userId: string,
    requestedConversationId?: string,
    nowMs = Date.now()
  ): {
    readonly conversationId: string;
    readonly history: readonly StoredTurn[];
    readonly crossUserDenied: boolean;
  } {
    this.pruneExpired(nowMs);

    if (requestedConversationId) {
      const existing = this.conversations.get(requestedConversationId);
      if (existing) {
        if (existing.userId !== userId) {
          return {
            conversationId: "",
            history: [],
            crossUserDenied: true,
          };
        }
        return {
          conversationId: existing.conversationId,
          history: [...existing.turns],
          crossUserDenied: false,
        };
      }
    }

    const newId = crypto.randomUUID();
    const record: ConversationRecord = {
      conversationId: newId,
      userId,
      turns: [],
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };
    this.conversations.set(newId, record);
    this.enforceCapacity(userId);

    return {
      conversationId: newId,
      history: [],
      crossUserDenied: false,
    };
  }

  public appendExchange(
    userId: string,
    conversationId: string,
    userText: string,
    modelText: string,
    nowMs = Date.now()
  ): void {
    const record = this.conversations.get(conversationId);
    if (!record || record.userId !== userId) {
      return;
    }

    const nowIso = new Date(nowMs).toISOString();
    record.turns.push({ role: "user", text: userText.slice(0, 1500), createdAt: nowIso });
    record.turns.push({ role: "model", text: modelText.slice(0, 3000), createdAt: nowIso });

    while (record.turns.length > MAX_TURNS_PER_CONVERSATION) {
      record.turns.shift();
    }

    let totalChars = record.turns.reduce((sum, t) => sum + t.text.length, 0);
    while (totalChars > MAX_CONVERSATION_CHARS && record.turns.length > 2) {
      const removed = record.turns.shift();
      totalChars -= removed ? removed.text.length : 0;
    }

    record.updatedAtMs = nowMs;
  }

  public checkRateLimit(
    userId: string,
    nowMs = Date.now()
  ): { readonly allowed: boolean; readonly retryAfterSeconds?: number } {
    this.pruneExpired(nowMs);
    const existing = this.rateBuckets.get(userId) ?? [];
    if (existing.length >= RATE_LIMIT_MAX_REQUESTS) {
      const oldest = existing[0] ?? nowMs;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((RATE_LIMIT_WINDOW_MS - (nowMs - oldest)) / 1000)
      );
      return { allowed: false, retryAfterSeconds };
    }
    existing.push(nowMs);
    this.rateBuckets.set(userId, existing);
    return { allowed: true };
  }

  public clearForTesting(): void {
    this.conversations.clear();
    this.rateBuckets.clear();
  }
}

const globalKey = "__zuvi_assistant_session_store__";
const globalObj = globalThis as typeof globalThis & {
  [globalKey]?: AssistantSessionStore;
};

export function getAssistantSessionStore(): AssistantSessionStore {
  if (!globalObj[globalKey]) {
    globalObj[globalKey] = new AssistantSessionStore();
  }
  return globalObj[globalKey];
}
