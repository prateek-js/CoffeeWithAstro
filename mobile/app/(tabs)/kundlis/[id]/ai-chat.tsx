import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { ChatInterface, type ChatMessage } from "@/components/ai/ChatInterface";
import { UpgradePrompt } from "@/components/subscription/UpgradePrompt";
import { getSubscription, type SubscriptionData } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { FREE_AI_QUESTION_LIMIT } from "@/lib/config";

/**
 * AI chart-assistant chat screen (Task 23 — "AI chart assistant" per
 * plan.md; the "Barista Astro AI" naming referenced in
 * memory/progress.md's Task 42 is a later chunk's rename/expansion, not
 * this task's scope). No real AI provider exists yet (Tasks 30/31): every
 * send appends the user's message and a fixed placeholder assistant reply,
 * "AI integration coming soon."
 *
 * Token balance and tier are **real** data — fetched from
 * `GET /api/subscription` via `getSubscription` (`mobile/lib/api.ts`), the
 * same proxy route `frontend/components/subscription/SubscriptionBadge.tsx`
 * (Task 21) uses. Only the AI response itself is fabricated.
 *
 * The free-questions-used counter and token decrement are **UI-only**:
 * there is no backend endpoint yet that debits tokens or increments
 * `free_questions_used` (that's Tasks 30/31), so nothing computed here is
 * ever sent to any API. Design decision (plan.md left this to engineer
 * judgment): the counter initializes from the real
 * `subscription.freeQuestionsUsed` on load (so a user who already has
 * real prior usage sees an accurate starting count), then increments in
 * local component state for each message sent during this screen visit.
 * It is **not** persisted (no `AsyncStorage`/`SecureStore` write) — closing
 * this screen, navigating away and back, or restarting the app re-fetches
 * the real, unaffected server value and the local counter starts over from
 * it. This "resets per screen visit" behavior is intentional: since the
 * decrement/increment here is a simulation with no backend truth to persist
 * against, persisting it locally would risk the mobile app's displayed
 * balance silently drifting from the real server value over time with no
 * way to reconcile until Tasks 30/31 land a real endpoint.
 */
export default function AiChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();

  const [subscription, setSubscription] = useState<SubscriptionData | null>(null);
  const [loadingSubscription, setLoadingSubscription] = useState(true);
  const [subscriptionError, setSubscriptionError] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [questionsAsked, setQuestionsAsked] = useState(0);
  const [tokenBalance, setTokenBalance] = useState(0);
  const nextMessageId = useRef(0);

  useEffect(() => {
    (async () => {
      if (!token) return;
      setLoadingSubscription(true);
      setSubscriptionError(null);
      try {
        const data = await getSubscription(token);
        setSubscription(data);
        setQuestionsAsked(data.freeQuestionsUsed);
        setTokenBalance(data.tokenBalance);
      } catch {
        setSubscriptionError("Failed to load your subscription. Token balance may be inaccurate.");
      } finally {
        setLoadingSubscription(false);
      }
    })();
  }, [token]);

  const handleSend = useCallback(() => {
    const text = inputValue.trim();
    if (!text) return;

    nextMessageId.current += 1;
    const userMessage: ChatMessage = { id: `${id}-${nextMessageId.current}`, role: "user", text };

    nextMessageId.current += 1;
    const assistantMessage: ChatMessage = {
      id: `${id}-${nextMessageId.current}`,
      role: "assistant",
      text: "AI integration coming soon.",
    };

    setMessages((prev) => [...prev, userMessage, assistantMessage]);
    setInputValue("");

    setQuestionsAsked((prev) => {
      const next = prev + 1;
      // UI-only simulation: once the free quota is exceeded, each further
      // question "costs" 1 token from the displayed balance. This is never
      // charged against any real backend balance — see this screen's top
      // doc comment.
      if (next > FREE_AI_QUESTION_LIMIT) {
        setTokenBalance((balance) => Math.max(balance - 1, 0));
      }
      return next;
    });
  }, [inputValue, id]);

  const quotaReached = questionsAsked >= FREE_AI_QUESTION_LIMIT;

  return (
    <View style={styles.container}>
      <View style={styles.statusBar} testID="ai-chat-status-bar">
        {loadingSubscription ? (
          <ActivityIndicator size="small" />
        ) : (
          <>
            <Text style={styles.statusText}>{subscription?.tier ?? "FREE"}</Text>
            <Text style={styles.statusText} testID="ai-chat-token-balance">
              {tokenBalance} tokens
            </Text>
            <Text style={styles.statusText} testID="ai-chat-question-counter">
              {Math.min(questionsAsked, FREE_AI_QUESTION_LIMIT)}/{FREE_AI_QUESTION_LIMIT} free questions
            </Text>
          </>
        )}
      </View>
      {subscriptionError && <Text style={styles.error}>{subscriptionError}</Text>}

      {quotaReached && (
        <UpgradePrompt
          title="Free questions used up"
          message={`You've used all ${FREE_AI_QUESTION_LIMIT} free questions. Further questions use tokens from your balance — buy more any time.`}
          testID="ai-chat-upgrade-prompt"
        />
      )}

      <ChatInterface
        messages={messages}
        inputValue={inputValue}
        onChangeInput={setInputValue}
        onSend={handleSend}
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
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0,0,0,0.1)",
  },
  statusText: { fontSize: 12, fontWeight: "600", opacity: 0.8 },
  error: { color: "#dc2626", fontSize: 12, paddingHorizontal: 16, paddingTop: 4 },
});
