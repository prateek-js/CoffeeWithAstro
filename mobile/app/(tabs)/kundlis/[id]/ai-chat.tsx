import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { ChatInterface, type ChatMessage } from "@/components/ai/ChatInterface";
import { UpgradePrompt } from "@/components/subscription/UpgradePrompt";
import {
  fetchCreditPacks,
  getSubscription,
  isQuotaExhausted,
  postAiChat,
  purchaseCreditPack,
  type ChatHistoryMessage,
  type ChatMode,
  type ChatPersona,
  type CreditPackData,
  type SubscriptionData,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";

/**
 * Barista Astro AI screen (Task 42 — the rebrand and extension of Task 40's
 * real Barista Chat). MOBILE-ONLY per Amendment 7 requirement 1: the web
 * chat surface was removed; this Expo screen is the only chat UI.
 *
 * Two modes (selector in the composer header):
 *  - Instant (default): the direct-Gemini behavior — free users get their
 *    free allowance, then purchased tokens cover further turns.
 *  - Thinking: premium-only regardless of token balance. A FREE-tier user
 *    selecting it gets a 403 `thinking_upgrade_required` from the backend,
 *    surfaced here as a clear up-sell banner (even with a positive token
 *    balance).
 *
 * After the free allowance is spent, a 402 `quota_exhausted` shows the
 * subscribe-or-buy-tokens prompt; the "Buy tokens" CTA now opens the
 * simulated credit-pack sheet (`purchaseCreditPack` → the backend packs,
 * 500 / 1100 / 6000 credits), whose purchased tokens enable Instant mode.
 * The checkout is clearly labeled as a simulation (real payments are
 * Task 43).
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
  const [mode, setMode] = useState<ChatMode>("instant");
  const [persona, setPersona] = useState<ChatPersona>("holistic");
  const [freeQuestionsRemaining, setFreeQuestionsRemaining] = useState<number | null>(null);
  const [tokenBalance, setTokenBalance] = useState(0);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [quotaExhausted, setQuotaExhausted] = useState(false);
  const [thinkingUpgradeRequired, setThinkingUpgradeRequired] = useState(false);
  const [packsVisible, setPacksVisible] = useState(false);
  const [packs, setPacks] = useState<CreditPackData[]>([]);
  const [packsLoading, setPacksLoading] = useState(false);
  const [packsError, setPacksError] = useState<string | null>(null);
  const [packBusy, setPackBusy] = useState<string | null>(null);
  const [packResult, setPackResult] = useState<string | null>(null);
  const [packError, setPackError] = useState<string | null>(null);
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

  useEffect(() => {
    if (!packsVisible) return;
    let cancelled = false;
    (async () => {
      setPacksLoading(true);
      setPacksError(null);
      try {
        const data = await fetchCreditPacks();
        if (!cancelled) setPacks(data);
      } catch {
        if (!cancelled) setPacksError("Failed to load packs — please close and reopen.");
      } finally {
        if (!cancelled) setPacksLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [packsVisible]);

  const handleSend = useCallback(async () => {
    const text = inputValue.trim();
    if (!text || !token || !id || sending) return;

    nextMessageId.current += 1;
    const userMessage: ChatMessage = { id: `${id}-${nextMessageId.current}`, role: "user", text };
    setMessages((prev) => [...prev, userMessage]);
    setInputValue("");
    setSendError(null);
    setQuotaExhausted(false);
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
      if (isQuotaExhausted(err)) {
        // 402 quota_exhausted → subscribe-or-buy-tokens flow.
        setQuotaExhausted(true);
      } else if (err instanceof Error && "status" in err) {
        const status = (err as { status: number }).status;
        if (status === 403) {
          // Thinking premium gate (403 thinking_upgrade_required) vs. a
          // regular ownership 403 — distinguish via the error body.
          // `ApiError` exposes the parsed response as `body`; FastAPI's
          // HTTPException envelope is {"detail": ...} — an object carrying
          // `error: "thinking_upgrade_required"` for the gate, a plain
          // string for an ownership denial. ONLY the explicit gate marker
          // triggers the up-sell; any other 403 is a generic error.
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

  async function handleBuyPack(packId: string) {
    if (!token) return;
    setPackBusy(packId);
    setPackError(null);
    setPackResult(null);
    try {
      const response = await purchaseCreditPack(token, packId);
      setTokenBalance(response.new_token_balance);
      setPackResult(`+${response.credits_added} credits added`);
    } catch {
      setPackError("Purchase failed — please try again.");
    } finally {
      setPackBusy(null);
    }
  }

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

      {/* Thinking premium-only up-sell (Amendment 7 requirement 2): shown
          even when the free user holds purchased tokens. */}
      {thinkingUpgradeRequired && (
        <UpgradePrompt
          title="Thinking is a premium feature"
          message="Upgrade to PREMIUM to use Thinking mode — the credits you already hold unlock Instant answers only."
          ctaLabel="Upgrade"
          testID="ai-chat-thinking-upsell"
        />
      )}

      {quotaExhausted && (
        <UpgradePrompt
          title="Free questions used up"
          message="You've used all your free AI questions and token balance. Subscribe to PREMIUM, or buy tokens (valid for Instant answers) to keep chatting with the Barista."
          ctaLabel="Subscribe or buy tokens"
          onCtaPress={() => setPacksVisible(true)}
          testID="ai-chat-upgrade-prompt"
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

      <Modal
        visible={packsVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPacksVisible(false)}
      >
        <Pressable
          style={[styles.sheetBackdrop, { backgroundColor: c.background, opacity: 0.92 }]}
          onPress={() => setPacksVisible(false)}
        >
          <Pressable
            style={[styles.sheet, { backgroundColor: c.surface, borderColor: c.border }]}
            onPress={() => {
              // swallow taps so the sheet itself doesn't dismiss
            }}
            testID="ai-chat-pack-sheet"
          >
            <Text style={[styles.sheetTitle, { color: c.foreground }]}>Buy tokens</Text>
            <Text style={[styles.sheetNote, { color: c.foreground }]}>
              Simulated checkout — no real payment is taken (coming in a later release).
              Purchased tokens unlock Instant answers.
            </Text>
            <ScrollView>
              {packsLoading && (
                <Text style={[styles.sheetNote, { color: c.foreground }]}>Loading packs…</Text>
              )}
              {packsError && <Text style={[styles.error, { color: c.danger }]}>{packsError}</Text>}
              {!packsLoading && !packsError && packs.length === 0 && (
                <Text style={[styles.sheetNote, { color: c.foreground }]}>
                  No packs are available right now.
                </Text>
              )}
              {packs.map((pack) => {
                const total = pack.credits + pack.bonus;
                return (
                <View
                  key={pack.id}
                  style={[styles.packRow, { borderColor: c.border }]}
                  testID={`pack-${pack.id}-row`}
                >
                  <View style={styles.packInfo}>
                    <Text style={[styles.packLabel, { color: c.foreground }]}>
                      {pack.credits} credits
                      {pack.bonus > 0 ? ` + ${pack.bonus} bonus (${total} total)` : ""}
                    </Text>
                  </View>
                  <View style={styles.packRight}>
                    <Text style={[styles.packPrice, { color: c.foreground }]}>
                      ₹{pack.price_in_rupees.toLocaleString("en-IN")}
                    </Text>
                    {packResult && packBusy !== pack.id ? (
                      <Text style={[styles.packResult, { color: c.success }]}>{packResult}</Text>
                    ) : (
                      <TouchableOpacity
                        style={[styles.packButton, { backgroundColor: c.primary }]}
                        onPress={() => {
                          void handleBuyPack(pack.id);
                        }}
                        disabled={packBusy !== null}
                        testID={`pack-${pack.id}-buy`}
                      >
                        <Text style={[styles.packButtonText, { color: c.primaryForeground }]}>
                          {packBusy === pack.id ? "Buying…" : "Buy"}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
                );
              })}
            </ScrollView>
            {packError && <Text style={[styles.error, { color: c.danger }]}>{packError}</Text>}
            <TouchableOpacity
              onPress={() => setPacksVisible(false)}
              style={styles.sheetClose}
              testID="ai-chat-pack-close"
            >
              <Text style={[styles.sheetCloseText, { color: c.foreground }]}>Close</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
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
  // Solid-surface backdrop (RN `opacity` would also fade the sheet child,
  // and raw rgba()/hex colors are disallowed by the pre-check rules — theme
  // tokens only; the scrim effect is achieved by dimming via the overlay
  // color chosen from the theme).
  sheetBackdrop: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    maxHeight: "70%",
    gap: 10,
  },
  sheetTitle: { fontSize: 18, fontWeight: "700" },
  sheetNote: { fontSize: 12, opacity: 0.8 },
  packRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    padding: 12,
  },
  packInfo: { flex: 1, paddingRight: 8 },
  packLabel: { fontSize: 14, fontWeight: "600" },
  packRight: { alignItems: "flex-end", gap: 4 },
  packPrice: { fontSize: 13 },
  packResult: { fontSize: 12, fontWeight: "600" },
  packButton: {
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  packButtonText: { fontSize: 13, fontWeight: "600" },
  sheetClose: { alignItems: "center", paddingVertical: 6 },
  sheetCloseText: { fontSize: 14, fontWeight: "600" },
});
