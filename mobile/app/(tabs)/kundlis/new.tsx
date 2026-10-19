import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { createKundli, getAppSettings, isKundliLimitReached } from "@/lib/api";
import { useActiveKundli } from "@/lib/active-kundli";
import { useAuth } from "@/lib/auth";
import { FREE_TIER_KUNDLI_LIMIT } from "@/lib/config";
import { validateKundliInput, type KundliValidationErrors } from "@/lib/kundli-validation";
import { ChartLimitCounterNative } from "@/components/subscription/ChartLimitCounterNative";
import { Button, Input, ScreenBackground, withAlpha } from "@/components/ui";
import { useTheme } from "@/lib/theme";

/**
 * New-kundli form (Task 22 acceptance criteria: "Adding a new kundli
 * creates it via the API; free-user limit ... shows upgrade prompt").
 *
 * Plain `TextInput`s for date/time (`YYYY-MM-DD` / `HH:MM`) rather than a
 * native date/time picker — kept deliberately dependency-free for this
 * task's scope; `validateKundliInput` (ported from
 * `frontend/lib/kundli-validation.ts`) gives the same inline format errors
 * as the web form before a submit is even attempted.
 */
export default function NewKundliScreen() {
  const { token } = useAuth();
  const { setActiveKundliId, reload } = useActiveKundli();
  const { theme } = useTheme();
  const c = theme.colors;
  const router = useRouter();

  const [name, setName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [timeOfBirth, setTimeOfBirth] = useState("");
  const [placeOfBirth, setPlaceOfBirth] = useState("");
  const [errors, setErrors] = useState<KundliValidationErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [limitReached, setLimitReached] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [maxFreeKundlis, setMaxFreeKundlis] = useState(FREE_TIER_KUNDLI_LIMIT);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const settings = await getAppSettings();
        if (!cancelled) setMaxFreeKundlis(settings.maxFreeKundlis);
      } catch {
        // Keep the FREE_TIER_KUNDLI_LIMIT fallback already in state.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const onSubmit = async () => {
    if (!token) return;

    const input = { name, dateOfBirth, timeOfBirth, placeOfBirth };
    const { valid, errors: validationErrors } = validateKundliInput(input);
    setErrors(validationErrors);
    if (!valid) return;

    setSubmitError(null);
    setLimitReached(false);
    setSubmitting(true);
    try {
      const kundli = await createKundli(token, input);
      setActiveKundliId(kundli.id);
      reload();
      router.replace(`/(tabs)/kundlis/${kundli.id}`);
    } catch (err) {
      if (isKundliLimitReached(err)) {
        setLimitReached(true);
      } else {
        setSubmitError("Failed to create kundli. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenBackground>
    <ScrollView contentContainerStyle={styles.container}>
      {/* TASK-030: proactive free-tier chart-limit counter — sits alongside
          (not instead of) the reactive 403 banner below. */}
      <ChartLimitCounterNative />

      {limitReached && (
        <View
          style={[
            styles.upgradeBanner,
            {
              backgroundColor: withAlpha(c.warning, 0.15),
              borderColor: withAlpha(c.warning, 0.3),
              borderRadius: theme.radii.md,
            },
          ]}
          testID="kundli-limit-banner"
        >
          <Text style={[styles.upgradeTitle, { color: c.foreground }]}>Free-tier limit reached</Text>
          <Text style={[styles.upgradeText, { color: c.foreground }]}>
            Free accounts can save up to {maxFreeKundlis} kundlis. Upgrade to Premium from
            the CoffeeWithAstro web app for unlimited kundlis.
          </Text>
        </View>
      )}

      <Input
        label="Name"
        value={name}
        onChangeText={setName}
        placeholder="e.g. Jane Doe"
        error={errors.name}
        testID="input-name"
      />

      <Input
        label="Date of birth"
        value={dateOfBirth}
        onChangeText={setDateOfBirth}
        placeholder="YYYY-MM-DD"
        error={errors.dateOfBirth}
        testID="input-dob"
      />

      <Input
        label="Time of birth"
        value={timeOfBirth}
        onChangeText={setTimeOfBirth}
        placeholder="HH:MM (24-hour)"
        error={errors.timeOfBirth}
        testID="input-tob"
      />

      <Input
        label="Place of birth"
        value={placeOfBirth}
        onChangeText={setPlaceOfBirth}
        placeholder="e.g. Mumbai, India"
        error={errors.placeOfBirth}
        testID="input-pob"
      />

      {submitError && <Text style={[styles.error, { color: c.danger }]}>{submitError}</Text>}

      <Button
        onPress={onSubmit}
        isLoading={submitting}
        style={styles.button}
        textStyle={styles.buttonText}
        testID="submit-kundli-button"
      >
        {submitting ? "Saving…" : "Save Kundli"}
      </Button>
    </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  error: { fontSize: 12 },
  button: { paddingVertical: 12 },
  buttonText: { fontWeight: "600", fontSize: 15 },
  upgradeBanner: {
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  upgradeTitle: { fontWeight: "700", fontSize: 14 },
  upgradeText: { fontSize: 13, opacity: 0.8 },
});
