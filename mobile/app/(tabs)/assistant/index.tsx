import { FeatureGateNative } from "@/components/feature-flags/FeatureGateNative";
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
  postGeneralChat,
  type ChatHistoryMessage,
  type ChatMode,
  type CreditPackData,
  type SubscriptionData,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { checkout, checkoutErrorMessage } from "@/lib/checkout";
import { useTheme } from "@/lib/theme";

/**
 * TASK-025: the generic (kundli-less) "Assistant" chat — companion to the
 * premium-only per-kundli Barista chat (TASK-024). Uses `postGeneralChat`
 * (no `kundli_id`), so the backend skips chart generation and forces
 * `persona` to "holistic" (no persona picker here). FREE users get 10 free
 * questions shared with the rest of the app's global counter, then
 * purchased tokens; PREMIUM users additionally get "Pro" (thinking) mode.
 *
 * Mode labels are "Lite"/"Pro" here (aliasing instant/thinking) per the
 * product framing for this tab — the underlying `ChatMode` values and
 * backend gates are unchanged from the per-kundli chat.
 */
function AssistantScreenContent() {
  const { token } = useAuth();
  const { theme } = useTheme();
  const c = theme.colors;

  const [subscription, setSubscription] = useState<SubscriptionData | null>(null);
  const [loadingSubscription, setLoadingSubscription] = useState(true);
  const [subscriptionError, setSubscriptionError] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [mode, setMode] = useState<ChatMode>("instant");
  const [freeQuestionsRemaining, setFreeQuestionsRemaining] = useState<number | null>(null);
  const [tokenBalance, setTokenBalance] = useState(0);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [quotaExhausted, setQuotaExhausted] = useState(false);
  const [proUpgradeRequired, setProUpgradeRequired] = useState(false);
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
    if (!text || !token || sending) return;

    nextMessageId.current += 1;
    const userMessage: ChatMessage = { id: `assistant-${nextMessageId.current}`, role: "user", text };
    setMessages((prev) => [...prev, userMessage]);
    setInputValue("");
    setSendError(null);
    setQuotaExhausted(false);
    setProUpgradeRequired(false);
    setSending(true);

    const conversationHistory: ChatHistoryMessage[] = messages.map((m) => ({
      role: m.role,
      content: m.text,
    }));

    try {
      const response = await postGeneralChat(token, text, conversationHistory, mode);
      nextMessageId.current += 1;
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${nextMessageId.current}`,
          role: "assistant",
          text: response.reply,
        },
      ]);
      setFreeQuestionsRemaining(response.free_questions_remaining);
      setTokenBalance(response.token_balance);
    } catch (err) {
      nextMessageId.current += 1;
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${nextMessageId.current}`,
          role: "assistant",
          text: "Sorry — the Barista couldn't answer right now. Please try again.",
        },
      ]);
      if (isQuotaExhausted(err)) {
        setQuotaExhausted(true);
      } else if (err instanceof Error && "status" in err) {
        const status = (err as { status: number }).status;
        if (status === 403) {
          // Pro-mode premium gate (403 thinking_upgrade_required, relabeled
          // "Pro" for this tab) — the only 403 this screen's request shape
          // can produce, since there is no kundli ownership check here.
          setProUpgradeRequired(true);
        }
      }
    } finally {
      setSending(false);
    }
  }, [inputValue, token, sending, messages, mode]);

  async function handleBuyPack(packId: string) {
    if (!token) return;
    setPackBusy(packId);
    setPackError(null);
    setPackResult(null);
    try {
      const result = await checkout(token, { kind: "credit_pack", referenceId: packId });
      if (result.status === "SUCCEEDED") {
        // The credited balance comes from the subscription record, not the payment.
        const refreshed = await getSubscription(token);
        setSubscription(refreshed);
        setTokenBalance(refreshed.tokenBalance);
        setPackResult("Credits added");
      } else if (result.status === "FAILED") {
        setPackError("Payment failed — no charge was applied.");
      } else {
        setPackError("Your payment is still processing. Check back in a moment.");
      }
    } catch (err) {
      setPackError(checkoutErrorMessage(err, "pack"));
    } finally {
      setPackBusy(null);
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <View style={[styles.statusBar, { borderBottomColor: c.border }]} testID="assistant-status-bar">
        {loadingSubscription ? (
          <ActivityIndicator size="small" color={c.primary} />
        ) : (
          <>
            <Text style={[styles.statusText, { color: c.foreground }]}>
              {subscription?.tier ?? "FREE"}
            </Text>
            <Text style={[styles.statusText, { color: c.foreground }]} testID="assistant-token-balance">
              {tokenBalance} tokens
            </Text>
            <Text
              style={[styles.statusText, { color: c.foreground }]}
              testID="assistant-question-counter"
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

      {/* Pro-only up-sell — shown even when the free user holds purchased
          tokens, since Pro is gated on tier, not balance. */}
      {proUpgradeRequired && (
        <UpgradePrompt
          title="Pro is a premium feature"
          message="Upgrade to PREMIUM to use Pro mode — the credits you already hold unlock Lite answers only."
          ctaLabel="Upgrade"
          testID="assistant-pro-upsell"
        />
      )}

      {quotaExhausted && (
        <UpgradePrompt
          title="Free questions used up"
          message="You've used all your free AI questions and token balance. Subscribe to PREMIUM, or buy tokens (valid for Lite answers) to keep chatting with the Barista."
          ctaLabel="Subscribe or buy tokens"
          onCtaPress={() => setPacksVisible(true)}
          testID="assistant-upgrade-prompt"
        />
      )}

      {/* Lite (instant) vs Pro (thinking, premium-only) mode selector — no
          persona picker: the generic chat is holistic-only server-side. */}
      <View
        style={[styles.modeBar, { borderBottomColor: c.border }]}
        testID="assistant-mode-bar"
      >
        <Text style={[styles.modeLabel, { color: c.foreground }]}>Barista Astro Assistant</Text>
        <View style={styles.modeSwitch}>
          {(["instant", "thinking"] as ChatMode[]).map((m) => (
            <TouchableOpacity
              key={m}
              onPress={() => {
                setMode(m);
                setProUpgradeRequired(false);
              }}
              style={[
                styles.modeButton,
                {
                  backgroundColor: mode === m ? c.primary : c.surface,
                  borderColor: c.border,
                },
              ]}
              testID={`assistant-mode-${m}`}
            >
              <Text
                style={[
                  styles.modeButtonText,
                  {
                    color: mode === m ? c.primaryForeground : c.foreground,
                  },
                ]}
              >
                {m === "instant" ? "Lite" : "Pro ✦"}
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
            testID="assistant-pack-sheet"
          >
            <Text style={[styles.sheetTitle, { color: c.foreground }]}>Buy tokens</Text>
            <Text style={[styles.sheetNote, { color: c.foreground }]}>
              Simulated checkout — no real payment is taken (coming in a later release).
              Purchased tokens unlock Lite answers.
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
                    testID={`assistant-pack-${pack.id}-row`}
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
                          testID={`assistant-pack-${pack.id}-buy`}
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
              testID="assistant-pack-close"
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

export default function AssistantScreen() {
  return (
    <FeatureGateNative feature="ai_assistant" title="The AI Assistant" whenHidden="notice">
      <AssistantScreenContent />
    </FeatureGateNative>
  );
}
