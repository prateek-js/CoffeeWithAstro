"use client";

import { useEffect, useRef, useState } from "react";

import { QuotaCounter } from "@/components/ai/QuotaCounter";
import { TokenPurchaseModal } from "@/components/subscription/TokenPurchaseModal";
import { useBaristaChat } from "@/hooks/useBaristaChat";

/**
 * Client-side orchestrator for the Barista Chat page (plan.md Task 32):
 * owns the `useBaristaChat` state and renders the message list, the text
 * input, the quota counter, and the loading indicator while a reply is in
 * flight. A 402 `quota_exhausted` response opens Task 21's
 * `TokenPurchaseModal` instead of showing an error (acceptance criterion 3).
 */

export interface ChatInterfaceProps {
  kundliId: string;
}

export function ChatInterface({ kundliId }: ChatInterfaceProps) {
  const { messages, quota, sending, error, sendMessage } =
    useBaristaChat(kundliId);
  const [draft, setDraft] = useState("");
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  // Keep the newest message in view as the conversation grows.
  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, sending]);

  async function handleSend() {
    const trimmed = draft.trim();
    if (trimmed.length === 0 || sending) {
      return;
    }
    setDraft("");

    const outcome = await sendMessage(trimmed);
    if (outcome.kind === "quota_exhausted") {
      // Quota is gone — open the upgrade flow instead of erroring.
      setIsPurchaseModalOpen(true);
      return;
    }
  }

  return (
    <div data-spec-id="barista-chat" data-spec-label="Barista Chat" className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <QuotaCounter
          freeQuestionsRemaining={quota?.freeQuestionsRemaining ?? null}
          tokenBalance={quota?.tokenBalance ?? null}
        />
        <button
          type="button"
          onClick={() => setIsPurchaseModalOpen(true)}
          className="text-sm underline underline-offset-4"
        >
          Buy tokens
        </button>
      </div>

      <div
        data-testid="chat-message-list"
        className="flex min-h-64 flex-col gap-3 rounded-lg border border-black/10 p-4 dark:border-white/15"
      >
        {messages.length === 0 && !sending && (
          <p className="text-sm text-foreground/60">
            Ask the barista anything about this chart — order up.
          </p>
        )}

        {messages.map((message, index) => (
          <div
            key={`${message.role}-${index}`}
            data-testid={message.role === "user" ? "chat-user-message" : "chat-assistant-message"}
            className={
              message.role === "user"
                ? "self-end max-w-[80%] rounded-lg bg-foreground px-3 py-2 text-sm text-background"
                : "self-start max-w-[80%] rounded-lg bg-surface-muted px-3 py-2 text-sm"
            }
          >
            {message.content}
          </div>
        ))}

        {sending && (
          <div
            data-testid="chat-loading-indicator"
            className="self-start rounded-lg bg-surface-muted px-3 py-2 text-sm text-foreground/60"
            role="status"
          >
            The barista is brewing your answer…
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSend();
        }}
      >
        <label htmlFor="barista-chat-input" className="sr-only">
          Message the barista
        </label>
        <input
          id="barista-chat-input"
          type="text"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Ask about this kundli…"
          className="flex-1 rounded-lg border border-black/10 bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent dark:border-white/15"
        />
        <button
          type="submit"
          disabled={sending || draft.trim().length === 0}
          className="rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
        >
          Send
        </button>
      </form>

      <TokenPurchaseModal
        isOpen={isPurchaseModalOpen}
        onClose={() => setIsPurchaseModalOpen(false)}
      />
    </div>
  );
}
