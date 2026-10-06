import { FeatureGateNative } from "@/components/feature-flags/FeatureGateNative";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { ChatInterface, type ChatMessage } from "@/components/ai/ChatInterface";
import { UpgradePrompt } from "@/components/subscription/UpgradePrompt";
import {
  getSubscription,
  postAiChat,
  type ChatHistoryMessage,
  type ChatMode,
  type ChatPersona,
  type SubscriptionData,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";

/**
 * Barista Astro AI screen, scoped to a specific saved birth chart
 * (kundli). MOBILE-ONLY per Amendment 7 requirement 1: the web chat
 * surface was removed; this Expo screen is the only chat UI.
 *
 * TASK-023/024: chatting about a specific kundli is hard premium-only —
 * FREE-tier users see a full-screen upgrade prompt instead of the
 * composer (no free allowance, no token purchase on this screen; that
 * flow lives on the free, kundli-less "Assistant" chat instead).
 *
 * PREMIUM users get the Instant/Thinking mode selector:
 *  - Instant (default): the direct-Gemini behavior.
 *  - Thinking: uses the premium Gemini model. Kept behind its own gate
 *    defensively — a stale subscription read could still trigger the
 *    backend's 403 `thinking_upgrade_required`.
 */
function AiChatScreenContent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const { theme } = useTheme();
  const c = theme.colors;

  const [subscription, setSubscription] = useState<SubscriptionData | null>(null);
  const [loadingSubscription, setLoadingSubscription] = useState(true);
  const [subscriptionError, setSubscriptionError] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [mode, setMode] = useState<ChatMode>("instant");
  const [persona, setPersona] = useState<ChatPersona>("holistic");
  const [freeQuestionsRemaining, setFreeQuestionsRemaining] = useState<number | null>(null);
  const [tokenBalance, setTokenBalance] = useState(0);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [thinkingUpgradeRequired, setThinkingUpgradeRequired] = useState(false);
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
          Math.max(data.freeQuestionsLimit - data.freeQuestionsUsed, 0),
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
    setThinkingUpgradeRequired(false);
    setSending(true);

    // Conversation history = every turn before this message, in order.
    const conversationHistory: ChatHistoryMessage[] = messages.map((m) => ({
      role: m.role,
      content: m.text,
    }));

    try {
      const response = await postAiChat(token, id, text, conversationHistory, mode, persona);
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
      if (err instanceof Error && "status" in err) {
        const status = (err as { status: number }).status;
        if (status === 403) {
          // Thinking premium gate (403 thinking_upgrade_required), the
          // kundli-chat premium gate (403 premium_required — a defensive
          // check in case the subscription state is stale), vs. a regular
          // ownership 403 — distinguish via the error body. `ApiError`
          // exposes the parsed response as `body`; FastAPI's HTTPException
          // envelope is {"detail": ...} — an object carrying `error: ...`
          // for the gates, a plain string for an ownership denial.
          const body = (err as { body?: unknown }).body;
          const detail =
            body && typeof body === "object"
              ? (body as { detail?: unknown }).detail
              : undefined;
          const gateError =
            detail && typeof detail === "object"
              ? (detail as { error?: unknown }).error
              : undefined;
          if (gateError === "thinking_upgrade_required") {
            setThinkingUpgradeRequired(true);
          } else if (gateError === "premium_required") {
            setSendError("This chat is a premium feature. Please refresh — your subscription status may be out of date.");
          } else {
            setSendError("You do not have access to this kundli.");
          }
        } else if (status === 404) {
          setSendError("Kundli not found.");
        }
      }
    } finally {
      setSending(false);
    }
  }, [inputValue, token, id, sending, messages, mode, persona]);

  const isPremium = subscription?.tier === "PREMIUM";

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
              {freeQuestionsRemaining === null
                ? "…"
                : `${freeQuestionsRemaining} free questions left`}
            </Text>
          </>
        )}
      </View>
      {subscriptionError && <Text style={[styles.error, { color: c.danger }]}>{subscriptionError}</Text>}
      {sendError && <Text style={[styles.error, { color: c.danger }]}>{sendError}</Text>}

      {!loadingSubscription && !isPremium && (
        <View style={styles.gateContainer} testID="ai-chat-premium-gate">
          <UpgradePrompt
            title="Chatting about this chart is a premium feature"
            message="Upgrade to PREMIUM to chat with the Barista about this specific birth chart, or try the general Assistant chat, which is free."
            ctaLabel="Upgrade"
            testID="ai-chat-premium-upsell"
          />
        </View>
      )}

      {!loadingSubscription && isPremium && (
        <>
          {/* Thinking premium-only up-sell — defensive: this screen is
              already premium-gated, but a stale subscription read could
              still trigger the backend's 403 thinking_upgrade_required. */}
          {thinkingUpgradeRequired && (
            <UpgradePrompt
              title="Thinking is a premium feature"
              message="Upgrade to PREMIUM to use Thinking mode — the credits you already hold unlock Instant answers only."
              ctaLabel="Upgrade"
              testID="ai-chat-thinking-upsell"
            />
          )}

          {/* Mode selector — Instant (default) vs Thinking (premium-only) —
              plus the TASK-007 persona picker (reading style), an axis
              independent of mode. */}
          <View
            style={[styles.modeBar, { borderBottomColor: c.border }]}
            testID="ai-chat-mode-bar"
          >
            <Text style={[styles.modeLabel, { color: c.foreground }]}>Barista Astro AI</Text>
            <View style={styles.modeSwitch}>
              {(["instant", "thinking"] as ChatMode[]).map((m) => (
                <TouchableOpacity
                  key={m}
                  onPress={() => {
                    setMode(m);
                    setThinkingUpgradeRequired(false);
                  }}
                  style={[
                    styles.modeButton,
                    {
                      backgroundColor: mode === m ? c.primary : c.surface,
                      borderColor: c.border,
                    },
                  ]}
                  testID={`ai-chat-mode-${m}`}
                >
                  <Text
                    style={[
                      styles.modeButtonText,
                      {
                        color: mode === m ? c.primaryForeground : c.foreground,
                      },
                    ]}
                  >
                    {m === "instant" ? "Instant" : "Thinking ✦"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.personaSwitch} testID="ai-chat-persona-bar">
              {(
                [
                  ["holistic", "Holistic"],
                  ["vedic_kundli", "Vedic Kundli"],
                  ["coffee_alchemy", "Coffee Alchemy"],
                ] as [ChatPersona, string][]
              ).map(([p, label]) => (
                <TouchableOpacity
                  key={p}
                  onPress={() => setPersona(p)}
                  style={[
                    styles.modeButton,
                    {
                      backgroundColor: persona === p ? c.primary : c.surface,
                      borderColor: c.border,
                    },
                  ]}
                  testID={`ai-chat-persona-${p}`}
                >
                  <Text
                    style={[
                      styles.modeButtonText,
                      {
                        color: persona === p ? c.primaryForeground : c.foreground,
                      },
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <ChatInterface
            messages={messages}
            inputValue={inputValue}
            onChangeInput={setInputValue}
            onSend={() => {
              void handleSend();
            }}
            sendDisabled={sending}
          />
        </>
      )}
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
  modeBar: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  modeLabel: { fontSize: 12, fontWeight: "700" },
  modeSwitch: { flexDirection: "row", gap: 8 },
  personaSwitch: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  modeButton: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  modeButtonText: { fontSize: 12, fontWeight: "600" },
  gateContainer: { flex: 1, justifyContent: "center", padding: 16 },
});

export default function AiChatScreen() {
  return (
    <FeatureGateNative feature="ai_assistant" title="The AI Assistant" whenHidden="notice">
      <AiChatScreenContent />
    </FeatureGateNative>
  );
}
