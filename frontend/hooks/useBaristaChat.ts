"use client";

import { useCallback, useState } from "react";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatQuotaState {
  freeQuestionsRemaining: number;
  tokenBalance: number;
}

interface ChatSuccessResponse {
  reply: string;
  free_questions_remaining: number;
  token_balance: number;
}

export type ChatSendOutcome =
  | { kind: "success" }
  | { kind: "quota_exhausted" }
  | { kind: "error"; message: string };

interface UseBaristaChatResult {
  messages: ChatMessage[];
  quota: ChatQuotaState | null;
  sending: boolean;
  error: string | null;
  sendMessage: (message: string) => Promise<ChatSendOutcome>;
}

/**
 * Client-side state hook for the Barista Chat page (plan.md Task 32).
 *
 * Mirrors the `useDailyBrew`/`useChart` fetch-and-map pattern, adapted for
 * a conversational surface: an append-only message list plus a `sendMessage`
 * action that POSTs to `/api/ai/chat` and — on success — updates the quota
 * state from the response's `{free_questions_remaining, token_balance}`.
 *
 * A 402 `quota_exhausted` response is NOT surfaced as a generic error:
 * it's returned to the caller as an outcome so `ChatInterface` can open the
 * token-purchase modal instead (acceptance criterion 3). The user's message
 * is still appended before sending, and stays in the list.
 */
export function useBaristaChat(
  kundliId: string,
): UseBaristaChatResult {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [quota, setQuota] = useState<ChatQuotaState | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendMessage = useCallback(
    async (message: string): Promise<ChatSendOutcome> => {
      const trimmed = message.trim();
      if (trimmed.length === 0 || sending) {
        return { kind: "error", message: "Type a message first." };
      }

      setError(null);
      setSending(true);
      setMessages((prev) => [...prev, { role: "user", content: trimmed }]);

      // Snapshot of prior turns (the state before the user message was
      // appended above) — passed as conversation history so the barista
      // has conversational context.
      const history: ChatMessage[] = messages;
      try {
        const response = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kundli_id: kundliId,
            message: trimmed,
            conversation_history: history,
          }),
        });

        if (response.status === 402) {
          setError(null);
          return { kind: "quota_exhausted" };
        }

        if (!response.ok) {
          const fallback =
            response.status === 401
              ? "Please sign in to chat with the barista."
              : response.status === 403
                ? "You do not have access to this kundli."
                : response.status === 404
                  ? "Kundli not found."
                  : "The barista couldn't answer. Please try again.";
          const data = (await response.json().catch(() => null)) as
            | { error?: string }
            | null;
          const message = data?.error ?? fallback;
          setError(message);
          return { kind: "error", message };
        }

        const data = (await response.json()) as ChatSuccessResponse;
        setQuota({
          freeQuestionsRemaining: data.free_questions_remaining,
          tokenBalance: data.token_balance,
        });
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: data.reply },
        ]);
        return { kind: "success" };
      } catch {
        const message = "Network error — please try again.";
        setError(message);
        return { kind: "error", message };
      } finally {
        setSending(false);
      }
    },
    // `sending` guards concurrent sends; `kundliId` is stable per page.
    [kundliId, sending],
  );

  return { messages, quota, sending, error, sendMessage };
}
