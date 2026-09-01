import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { ChatInterface, type ChatMessage } from "@/components/ai/ChatInterface";
import { UpgradePrompt } from "@/components/subscription/UpgradePrompt";
import {
  getSubscription,
  isQuotaExhausted,
  postAiChat,
  type ChatHistoryMessage,
  type SubscriptionData,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { FREE_AI_QUESTION_LIMIT } from "@/lib/config";

/**
 * Barista Chat screen (Task 40 — supersedes Task 23's placeholder).
 *
 * Every send makes a **real** call to Task 31's `POST /ai/chat`
 * (`backend/app/routers/ai_chat.py`) via `postAiChat` (`mobile/lib/api.ts`),
 * passing the conversation history built from this screen's message list
 * so the model sees prior turns. The reply and the response's updated
 * `{free_questions_remaining, token_balance}` are rendered directly — no
 * more UI-only counter simulation. The counter shown is the *remaining*
 * free questions from the server, derived on load from
 * `getSubscription`'s `freeQuestionsUsed` (same proxy route as before) and
 * thereafter from each chat response's authoritative value.
 *
 * Quota handling mirrors web's Barista Chat (Task 32) and mobile's
 * Predictions screen (Task 39): a 402 `quota_exhausted` opens Task 23's
 * `UpgradePrompt` banner instead of a generic error. 403/404 (ownership)
 * surface as inline error text.
 */
export default function AiChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const { theme } = useTheme();
  const c = theme.colors;

  const [subscription, setSubscription] = useState<SubscriptionData | null>(null);
  const [loadingSubscription, setLoadingSubscription] = useState(true);
  const [subscriptionError, setSubscriptionError] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [freeQuestionsRemaining, setFreeQuestionsRemaining] = useState<number | null>(null);
  const [tokenBalance, setTokenBalance] = useState(0);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [quotaExhausted, setQuotaExhausted] = useState(false);
  const nextMessageId = useRef(0);

  useEffect(() => {
    (async () => {
      if (!token) return;
      setLoadingSubscription(true);
      setSubscriptionError(null);
      try {
        const data = await getSubscription(token);
        setSubscription(data);
        setFreeQuestionsRemaining(
          Math.max(FREE_AI_QUESTION_LIMIT - data.freeQuestionsUsed, 0),
        );
        setTokenBalance(data.tokenBalance);
      } catch {
        setSubscriptionError("Failed to load your subscription. Token balance may be inaccurate.");
      } finally {
        setLoadingSubscription(false);
      }
    })();
  }, [token]);

  const handleSend = useCallback(async () => {
    const text = inputValue.trim();
    if (!text || !token || !id || sending) return;

    nextMessageId.current += 1;
    const userMessage: ChatMessage = { id: `${id}-${nextMessageId.current}`, role: "user", text };
    setMessages((prev) => [...prev, userMessage]);
    setInputValue("");
    setSendError(null);
    setQuotaExhausted(false);
    setSending(true);

    // Conversation history = every turn before this message, in order.
    const conversationHistory: ChatHistoryMessage[] = messages.map((m) => ({
      role: m.role,
      content: m.text,
    }));

    try {
      const response = await postAiChat(token, id, text, conversationHistory);
      nextMessageId.current += 1;
      setMessages((prev) => [
        ...prev,
        {
          id: `${id}-${nextMessageId.current}`,
          role: "assistant",
          text: response.reply,
        },
      ]);
      // The server's authoritative quota state — not a local simulation.
      setFreeQuestionsRemaining(response.free_questions_remaining);
      setTokenBalance(response.token_balance);
    } catch (err) {
      nextMessageId.current += 1;
      setMessages((prev) => [
        ...prev,
        {
          id: `${id}-${nextMessageId.current}`,
          role: "assistant",
          text: "Sorry — the Barista couldn't answer right now. Please try again.",
        },
      ]);
      if (isQuotaExhausted(err)) {
        // 402 quota_exhausted → upgrade flow, not a generic error
        // (same pattern as the Predictions screen / web TokenPurchaseModal).
        setQuotaExhausted(true);
      } else if (err instanceof Error && "status" in err) {
        const status = (err as { status: number }).status;
        setSendError(
          status === 403
            ? "You do not have access to this kundli."
            : status === 404
              ? "Kundli not found."
              : null,
        );
      }
    } finally {
      setSending(false);
    }
  }, [inputValue, token, id, sending, messages]);

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <View style={[styles.statusBar, { borderBottomColor: c.border }]} testID="ai-chat-status-bar">
        {loadingSubscription ? (
          <ActivityIndicator size="small" color={c.primary} />
        ) : (
          <>
            <Text style={[styles.statusText, { color: c.foreground }]}>
              {subscription?.tier ?? "FREE"}
            </Text>
            <Text style={[styles.statusText, { color: c.foreground }]} testID="ai-chat-token-balance">
              {tokenBalance} tokens
            </Text>
            <Text
              style={[styles.statusText, { color: c.foreground }]}
              testID="ai-chat-question-counter"
            >
              {freeQuestionsRemaining ?? FREE_AI_QUESTION_LIMIT} free questions left
            </Text>
          </>
        )}
      </View>
      {subscriptionError && <Text style={[styles.error, { color: c.danger }]}>{subscriptionError}</Text>}
      {sendError && <Text style={[styles.error, { color: c.danger }]}>{sendError}</Text>}

      {quotaExhausted && (
        <UpgradePrompt
          title="Free questions used up"
          message="You've used all your free AI questions and token balance. Buy more tokens to keep chatting with the Barista."
          testID="ai-chat-upgrade-prompt"
        />
      )}

      <ChatInterface
        messages={messages}
        inputValue={inputValue}
        onChangeInput={setInputValue}
        onSend={() => {
          void handleSend();
        }}
        sendDisabled={sending}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  statusBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  statusText: { fontSize: 12, fontWeight: "600", opacity: 0.8 },
  error: { fontSize: 12, paddingHorizontal: 16, paddingTop: 4 },
});
