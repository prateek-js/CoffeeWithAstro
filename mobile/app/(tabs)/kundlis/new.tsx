import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { createKundli, getAppSettings, isKundliLimitReached } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { FREE_TIER_KUNDLI_LIMIT } from "@/lib/config";
import { validateKundliInput, type KundliValidationErrors } from "@/lib/kundli-validation";
import { ChartLimitCounterNative } from "@/components/subscription/ChartLimitCounterNative";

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
    <ScrollView contentContainerStyle={styles.container}>
      {/* TASK-030: proactive free-tier chart-limit counter — sits alongside
          (not instead of) the reactive 403 banner below. */}
      <ChartLimitCounterNative />

      {limitReached && (
        <View style={styles.upgradeBanner} testID="kundli-limit-banner">
          <Text style={styles.upgradeTitle}>Free-tier limit reached</Text>
          <Text style={styles.upgradeText}>
            Free accounts can save up to {maxFreeKundlis} kundlis. Upgrade to Premium from
            the CoffeeWithAstro web app for unlimited kundlis.
          </Text>
        </View>
      )}

      <View style={styles.field}>
        <Text style={styles.label}>Name</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="e.g. Jane Doe"
          testID="input-name"
        />
        {errors.name && <Text style={styles.error}>{errors.name}</Text>}
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Date of birth</Text>
        <TextInput
          style={styles.input}
          value={dateOfBirth}
          onChangeText={setDateOfBirth}
          placeholder="YYYY-MM-DD"
          testID="input-dob"
        />
        {errors.dateOfBirth && <Text style={styles.error}>{errors.dateOfBirth}</Text>}
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Time of birth</Text>
        <TextInput
          style={styles.input}
          value={timeOfBirth}
          onChangeText={setTimeOfBirth}
          placeholder="HH:MM (24-hour)"
          testID="input-tob"
        />
        {errors.timeOfBirth && <Text style={styles.error}>{errors.timeOfBirth}</Text>}
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Place of birth</Text>
        <TextInput
          style={styles.input}
          value={placeOfBirth}
          onChangeText={setPlaceOfBirth}
          placeholder="e.g. Mumbai, India"
          testID="input-pob"
        />
        {errors.placeOfBirth && <Text style={styles.error}>{errors.placeOfBirth}</Text>}
      </View>

      {submitError && <Text style={styles.error}>{submitError}</Text>}

      <TouchableOpacity
        style={[styles.button, submitting && styles.buttonDisabled]}
        onPress={onSubmit}
        disabled={submitting}
        testID="submit-kundli-button"
      >
        <Text style={styles.buttonText}>{submitting ? "Saving…" : "Save Kundli"}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: "600" },
  input: {
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.2)",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  error: { color: "#dc2626", fontSize: 12 },
  button: {
    backgroundColor: "#208AEF",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: "#fff", fontWeight: "600", fontSize: 15 },
  upgradeBanner: {
    backgroundColor: "#fef3c7",
    borderRadius: 8,
    padding: 12,
    gap: 4,
  },
  upgradeTitle: { fontWeight: "700", fontSize: 14 },
  upgradeText: { fontSize: 13, opacity: 0.8 },
});
