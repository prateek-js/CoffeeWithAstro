import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useTheme, type Theme } from "@/lib/theme";

import { buildDossierMarkdown } from "@/lib/dossier";
import { fetchChart, getKundli } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { getEvaluateResult } from "@/lib/evaluate-store";

/**
 * Export Dossier modal, native equivalent (Task 40) of the web
 * `ExportDossierModal.tsx` (Task 36).
 *
 * Same data assembly as web: kundli record (`getKundli` — the Next.js
 * `/api/kundli/[id]` route, ownership-checked), chart data (`fetchChart`
 * — FastAPI direct, the mobile chart-fetch path Task 22 established), and
 * the most recent `POST /evaluate` result from `mobile/lib/evaluate-store`
 * (the in-memory `Map` bridge — the RN analogue of web's `sessionStorage`
 * bridge; see that module's docstring). All three are handed to
 * `mobile/lib/dossier.ts`'s ported `buildDossierMarkdown`, which produces
 * the same Markdown as the web copy.
 *
 * Export path is **native-appropriate**: instead of clipboard +
 * `window.print()`, the dossier is shared via React Native's
 * `Share.share()` system share sheet (a plain text share of the Markdown).
 * RN's `Clipboard` API was deprecated out of core, and the share sheet is
 * the platform-idiomatic "get this text out of the app" affordance on both
 * iOS and Android — it covers copy-to-clipboard, Save to Files, print,
 * email, etc. in one native surface. Web's print-to-PDF path has no RN
 * equivalent without a new PDF dependency, which the plan's NFR amendment
 * deliberately avoided.
 */

export interface ExportDossierModalNativeProps {
  kundliId: string;
  isOpen: boolean;
  onClose: () => void;
}

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; markdown: string };

export function ExportDossierModalNative({
  kundliId,
  isOpen,
  onClose,
}: ExportDossierModalNativeProps) {
  const { theme } = useTheme();
  const { token } = useAuth();
  const styles = getStyles(theme);
  const c = theme.colors;

  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setState({ status: "loading" });
    try {
      // Fetch sequentially rather than in parallel so a 401 from the kundli
      // call (expired token) surfaces before a confusing chart error.
      const kundli = await getKundli(token, kundliId);
      const chart = await fetchChart(token, kundliId);

      // In-memory bridge from the run-rules screen (Task 23) — the RN
      // analogue of web's sessionStorage read. `null` when the rules have
      // never been run in this app session; the dossier still renders.
      const evaluateResult = getEvaluateResult(kundliId);

      const markdown = buildDossierMarkdown({
        kundli: {
          name: kundli.name,
          dateOfBirth: kundli.dateOfBirth,
          timeOfBirth: kundli.timeOfBirth,
          placeOfBirth: kundli.placeOfBirth,
        },
        chart,
        evaluateResult,
      });

      setState({ status: "ready", markdown });
    } catch (err) {
      const status = err instanceof Error && "status" in err ? (err as { status: number }).status : null;
      setState({
        status: "error",
        message:
          status === 401
            ? "Please sign in to export a dossier."
            : status === 403
              ? "You do not have access to this kundli."
              : status === 404
                ? "Kundli not found."
                : "Could not load the data needed for this dossier. Please try again.",
      });
    }
  }, [token, kundliId]);

  useEffect(() => {
    if (isOpen) {
      // Wrapped in an inner async IIFE (rather than calling `load()`
      // directly) so `setState` isn't invoked synchronously from within the
      // effect body — matches the pattern used in the kundli screens and
      // satisfies `react-hooks/set-state-in-effect`.
      (async () => {
        await load();
      })();
    }
  }, [isOpen, load]);

  const handleShare = useCallback(async () => {
    if (state.status !== "ready") return;
    try {
      await Share.share({ message: state.markdown });
      setShareFeedback("Opened share sheet");
    } catch {
      setShareFeedback("Share failed");
    }
  }, [state]);

  if (!isOpen) return null;

  return (
    <Modal visible={isOpen} animationType="slide" onRequestClose={onClose} testID="export-dossier-modal-native">
      <View style={[styles.container, { backgroundColor: c.background }]}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: c.foreground }]}>Export Dossier</Text>
          <Pressable onPress={onClose} hitSlop={12} testID="export-dossier-close">
            <Text style={[styles.close, { color: c.foreground }]}>Close</Text>
          </Pressable>
        </View>

        {state.status === "loading" && (
          <View style={styles.center}>
            <ActivityIndicator color={c.primary} />
            <Text style={[styles.body, { color: c.foreground }]}>Assembling dossier…</Text>
          </View>
        )}

        {state.status === "error" && (
          <View style={styles.bodyWrap}>
            <Text style={[styles.error, { color: c.danger }]}>{state.message}</Text>
          </View>
        )}

        {state.status === "ready" && (
          <>
            <ScrollView style={styles.markdownScroll}>
              <View style={[styles.markdownCard, { backgroundColor: c.surfaceMuted, borderColor: c.border }]}>
                <Text style={[styles.markdown, { color: c.foreground }]} testID="export-dossier-markdown">
                  {state.markdown}
                </Text>
              </View>
            </ScrollView>
            <View style={styles.actions}>
              <Pressable
                style={[styles.button, { backgroundColor: c.primary }]}
                onPress={() => {
                  void handleShare();
                }}
                testID="export-dossier-share"
              >
                <Text style={[styles.buttonText, { color: c.primaryForeground }]}>Share dossier</Text>
              </Pressable>
              {shareFeedback && <Text style={[styles.feedback, { color: c.foreground }]}>{shareFeedback}</Text>}
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}

const getStyles = (theme: Theme) =>
  StyleSheet.create({
    container: { flex: 1 },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      padding: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
    },
    title: { fontSize: 18, fontWeight: "700" },
    close: { fontSize: 14, opacity: 0.6 },
    bodyWrap: { padding: 16 },
    center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
    body: { fontSize: 14, marginTop: 8 },
    markdownScroll: { flex: 1 },
    markdownCard: {
      margin: 16,
      padding: 14,
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
    },
    markdown: { fontSize: 13, lineHeight: 19 },
    actions: { padding: 16, gap: 8 },
    button: { paddingVertical: 12, borderRadius: 10, alignItems: "center" },
    buttonText: { fontWeight: "600", fontSize: 15 },
    feedback: { fontSize: 12, opacity: 0.6, textAlign: "center" },
    error: { fontSize: 14 },
  });
