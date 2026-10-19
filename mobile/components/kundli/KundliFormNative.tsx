import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";

import { Button, Input, ScreenBackground } from "@/components/ui";
import { validateKundliInput, type KundliInput, type KundliValidationErrors } from "@/lib/kundli-validation";
import { useTheme } from "@/lib/theme";

/**
 * Shared kundli form for "New Kundli" and "Edit Kundli" (native port of
 * `frontend/components/kundli/KundliForm.tsx`): plain text inputs
 * (`YYYY-MM-DD` / `HH:MM`) validated with the same rules as the web form
 * before `onSubmit` is called. The parent owns the API call, maps failures
 * to `submitError`, and may place extra content (limit counter, banner)
 * above the fields via `header`.
 */
export interface KundliFormNativeProps {
  initialValues?: Partial<KundliInput>;
  submitLabel: string;
  submittingLabel: string;
  onSubmit: (values: KundliInput) => Promise<void>;
  submitError?: string | null;
  header?: ReactNode;
}

export function KundliFormNative({
  initialValues,
  submitLabel,
  submittingLabel,
  onSubmit,
  submitError,
  header,
}: KundliFormNativeProps) {
  const { theme } = useTheme();
  const [name, setName] = useState(initialValues?.name ?? "");
  const [dateOfBirth, setDateOfBirth] = useState(initialValues?.dateOfBirth ?? "");
  const [timeOfBirth, setTimeOfBirth] = useState(initialValues?.timeOfBirth ?? "");
  const [placeOfBirth, setPlaceOfBirth] = useState(initialValues?.placeOfBirth ?? "");
  const [errors, setErrors] = useState<KundliValidationErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    const values = { name, dateOfBirth, timeOfBirth, placeOfBirth };
    const { valid, errors: validationErrors } = validateKundliInput(values);
    setErrors(validationErrors);
    if (!valid) return;

    setSubmitting(true);
    try {
      await onSubmit(values);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenBackground>
      <ScrollView contentContainerStyle={styles.container}>
        {header}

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

        {submitError ? <Text style={[styles.error, { color: theme.colors.danger }]}>{submitError}</Text> : null}

        <Button
          onPress={handleSubmit}
          isLoading={submitting}
          style={styles.button}
          textStyle={styles.buttonText}
          testID="submit-kundli-button"
        >
          {submitting ? submittingLabel : submitLabel}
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
});
