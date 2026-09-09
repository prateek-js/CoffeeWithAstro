import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import {
  isQuotaExhausted,
  postDreamInterpret,
  type DreamInterpretData,
  type DreamerRole,
} from "@/lib/api";
import { useTheme } from "@/lib/theme";

/**
 * Native dream interpreter form + result (TASK-010) — the mobile
 * counterpart of the web `DreamInterpreter`/`DreamOutput` components.
 * Owns the text/datetime/location inputs, the context-flag switches, the
 * dreamer-role pills, and the Yama + interpretation + omens + remedy
 * rendering. Quota exhaustion is surfaced to the caller via
 * `onQuotaExhausted` so the screen can show the UpgradePrompt.
 */

const DREAMER_ROLES: { value: DreamerRole; label: string }[] = [
  { value: "ordinary", label: "Ordinary" },
  { value: "scholar_priest", label: "Scholar/Priest" },
  { value: "ruler_leader", label: "Ruler/Leader" },
];

const CONTEXT_FLAGS: {
  key: "daytimeDream" | "recalledLate" | "afterNightmare" | "sick";
  label: string;
}[] = [
  { key: "daytimeDream", label: "Daytime dream (nap)" },
  { key: "recalledLate", label: "Recalled late" },
  { key: "afterNightmare", label: "After a nightmare" },
  { key: "sick", label: "Feeling unwell" },
];

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function localDatetimeValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export interface DreamInterpreterNativeProps {
  token: string | null;
  onQuotaExhausted?: () => void;
}

export function DreamInterpreterNative({
  token,
  onQuotaExhausted,
}: DreamInterpreterNativeProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  const [dreamText, setDreamText] = useState("");
  const [dreamDatetime, setDreamDatetime] = useState(() =>
    localDatetimeValue(new Date())
  );
  const [location, setLocation] = useState("");
  const [flags, setFlags] = useState({
    daytimeDream: false,
    recalledLate: false,
    afterNightmare: false,
    sick: false,
  });
  const [dreamerRole, setDreamerRole] = useState<DreamerRole>("ordinary");
  const [result, setResult] = useState<DreamInterpretData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const styles = getStyles(c);
  const textTooShort = dreamText.trim().length < 20;

  const onSubmit = useCallback(async () => {
    if (!token || loading || textTooShort || !location.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const data = await postDreamInterpret(token, {
        dream_text: dreamText,
        dream_datetime: new Date(dreamDatetime).toISOString(),
        location,
        daytime_dream: flags.daytimeDream,
        recalled_late: flags.recalledLate,
        after_nightmare: flags.afterNightmare,
        sick: flags.sick,
        dreamer_role: dreamerRole,
      });
      setResult(data);
    } catch (err) {
      setResult(null);
      if (isQuotaExhausted(err)) {
        onQuotaExhausted?.();
      } else {
        setError("The interpreter couldn't read this dream. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }, [token, loading, textTooShort, location, dreamText, dreamDatetime, flags, dreamerRole, onQuotaExhausted]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Text style={[styles.label, { color: c.foreground }]}>The dream</Text>
        <TextInput
          value={dreamText}
          onChangeText={setDreamText}
          multiline
          maxLength={5000}
          placeholder="Describe your dream — at least 20 characters."
          placeholderTextColor={`${c.foreground}66`}
          style={[
            styles.textarea,
            { backgroundColor: c.background, borderColor: c.border, color: c.foreground },
          ]}
          testID="dream-text-input"
        />
        {textTooShort && (
          <Text style={[styles.hint, { color: c.foreground }]}>
            {20 - dreamText.trim().length} more characters needed
          </Text>
        )}

        <Text style={[styles.label, { color: c.foreground }]}>When you had it</Text>
        <TextInput
          value={dreamDatetime}
          onChangeText={setDreamDatetime}
          placeholder="YYYY-MM-DDTHH:MM"
          placeholderTextColor={`${c.foreground}66`}
          style={[
            styles.input,
            { backgroundColor: c.background, borderColor: c.border, color: c.foreground },
          ]}
          testID="dream-datetime-input"
        />

        <Text style={[styles.label, { color: c.foreground }]}>Where you were</Text>
        <TextInput
          value={location}
          onChangeText={setLocation}
          placeholder="e.g. Delhi, India"
          placeholderTextColor={`${c.foreground}66`}
          style={[
            styles.input,
            { backgroundColor: c.background, borderColor: c.border, color: c.foreground },
          ]}
          testID="dream-location-input"
        />

        <Text style={[styles.label, { color: c.foreground }]}>Context</Text>
        <View style={styles.flagsRow}>
          {CONTEXT_FLAGS.map(({ key, label }) => (
            <View key={key} style={styles.flagsRow}>
              <Switch
                value={flags[key]}
                onValueChange={(value) =>
                  setFlags((prev) => ({ ...prev, [key]: value }))
                }
                testID={`dream-flag-${key}`}
              />
              <Text style={{ color: c.foreground, fontSize: 13 }}>{label}</Text>
            </View>
          ))}
        </View>

        <Text style={[styles.label, { color: c.foreground }]}>Dreamer role</Text>
        <View style={styles.flagsRow}>
          {DREAMER_ROLES.map(({ value, label }) => (
            <TouchableOpacity
              key={value}
              onPress={() => setDreamerRole(value)}
              style={[
                styles.rolePill,
                { borderColor: c.border },
                dreamerRole === value && { backgroundColor: c.primary, borderColor: c.primary },
              ]}
              testID={`dream-role-${value}`}
            >
              <Text
                style={{
                  color: dreamerRole === value ? c.primaryForeground : c.foreground,
                  fontSize: 13,
                }}
              >
                {label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          style={[styles.button, { backgroundColor: c.accent }, loading && styles.buttonDisabled]}
          onPress={() => void onSubmit()}
          disabled={loading || textTooShort || !location.trim()}
          testID="dream-submit"
        >
          <Text style={[styles.buttonText, { color: c.primaryForeground }]}>
            {loading ? "Consulting the night…" : "Interpret my dream"}
          </Text>
        </TouchableOpacity>

        {error && <Text style={[styles.error, { color: c.danger }]}>{error}</Text>}
      </View>

      {loading && !result && <ActivityIndicator color={c.primary} style={styles.spinner} />}

      {result && !loading && <DreamResultCard result={result} styles={styles} c={c} />}
    </ScrollView>
  );
}

function DreamResultCard({
  result,
  styles,
  c,
}: {
  result: DreamInterpretData;
  styles: ReturnType<typeof getStyles>;
  c: ThemeColors;
}) {
  const { yama } = result;
  const prophetic = yama.yama_number === 4 || yama.yama_number === 8;
  const borderColor = yama.is_daytime ? c.border : prophetic ? c.accent : c.primary;

  return (
    <View style={styles.content} testID="dream-result">
      <View style={[styles.card, { backgroundColor: c.surface, borderColor }]}>
        <Text style={[styles.overline, { color: c.foreground }]}>Yama of Night</Text>
        <Text style={[styles.cardTitle, { color: c.foreground }]}>
          {yama.yama_number === 0 ? "Daytime dream" : `Yama ${yama.yama_number} of 8`}
        </Text>
        <Text style={[styles.narrative, { color: c.foreground }]}>{yama.yama_name}</Text>
        {result.kundli_enriched && (
          <Text style={[styles.badge, { color: c.primary }]}>natal-enriched</Text>
        )}
      </View>

      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Text style={[styles.cardTitle, { color: c.foreground }]}>Interpretation</Text>
        <Text style={[styles.narrative, { color: c.foreground }]}>{result.interpretation}</Text>

        {result.omens.length > 0 && (
          <View style={styles.highlights}>
            {result.omens.map((omen, index) => (
              <Text key={index} style={[styles.highlight, { color: c.foreground }]}>
                • {omen}
              </Text>
            ))}
          </View>
        )}

        {result.remedy && (
          <View style={[styles.remedyBox, { borderColor: c.border }]}>
            <Text style={[styles.overline, { color: c.foreground }]}>Gentle remedy</Text>
            <Text style={[styles.remedyLine, { color: c.foreground }]}>{result.remedy}</Text>
          </View>
        )}

        <Text style={styles.quotaText}>
          {result.free_questions_remaining} free questions remaining · {result.token_balance} tokens
        </Text>
      </View>
    </View>
  );
}

// Theme colors type for the shared style factory.
type ThemeColors = ReturnType<typeof useTheme>["theme"]["colors"];

const getStyles = (c: ThemeColors) =>
  StyleSheet.create({
    container: { padding: 16, gap: 16 },
    card: {
      padding: 14,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      gap: 8,
    },
    overline: { fontSize: 10, fontWeight: "600", textTransform: "uppercase", opacity: 0.55, letterSpacing: 0.5 },
    cardTitle: { fontSize: 16, fontWeight: "600" },
    label: { fontSize: 13, fontWeight: "500", marginTop: 4 },
    textarea: {
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
      minHeight: 100,
      textAlignVertical: "top",
    },
    input: {
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
    },
    hint: { fontSize: 11, opacity: 0.6 },
    flagsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
    rolePill: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: StyleSheet.hairlineWidth,
    },
    button: {
      paddingVertical: 12,
      borderRadius: 8,
      alignItems: "center",
      marginTop: 8,
    },
    buttonDisabled: { opacity: 0.5 },
    buttonText: { fontWeight: "600", fontSize: 15 },
    error: { fontSize: 13 },
    spinner: { marginTop: 8 },
    content: { gap: 16 },
    badge: { fontSize: 12, alignSelf: "flex-start" },
    narrative: { fontSize: 14, lineHeight: 20 },
    highlights: { gap: 4, marginTop: 4 },
    highlight: { fontSize: 13 },
    remedyBox: {
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 8,
      padding: 10,
      gap: 4,
      marginTop: 4,
    },
    remedyLine: { fontSize: 12, lineHeight: 17 },
    quotaText: { fontSize: 12, opacity: 0.6, marginTop: 4 },
  });
