import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text } from "react-native";

import { KundliFormNative } from "@/components/kundli/KundliFormNative";
import { ScreenBackground } from "@/components/ui";
import { useActiveKundli } from "@/lib/active-kundli";
import { ApiError, getKundli, updateKundli, type Kundli } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { KundliInput } from "@/lib/kundli-validation";
import { useTheme } from "@/lib/theme";

const FIELDS: (keyof KundliInput)[] = ["name", "dateOfBirth", "timeOfBirth", "placeOfBirth"];

/**
 * Edit-kundli screen (native port of web's `kundlis/[id]/edit`). Only the
 * fields that actually changed are sent: the PATCH route drops every cached
 * chart for the kundli whenever birth data is in the payload, so a name-only
 * edit should not force a recompute. The route re-geocodes the place itself
 * when it changed.
 */
export default function EditKundliScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const { reload } = useActiveKundli();
  const { theme } = useTheme();
  const router = useRouter();

  const [kundli, setKundli] = useState<Kundli | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!token || !id) return;
    let cancelled = false;
    (async () => {
      try {
        const data = await getKundli(token, id);
        if (!cancelled) setKundli(data);
      } catch {
        if (!cancelled) setLoadError("Failed to load this kundli.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, id]);

  if (loadError) {
    return (
      <ScreenBackground style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: theme.colors.danger }} testID="edit-kundli-error">
          {loadError}
        </Text>
      </ScreenBackground>
    );
  }

  if (!kundli) {
    return (
      <ScreenBackground style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={theme.colors.primary} testID="edit-kundli-loading" />
      </ScreenBackground>
    );
  }

  const current: KundliInput = {
    name: kundli.name,
    dateOfBirth: kundli.dateOfBirth.slice(0, 10),
    timeOfBirth: kundli.timeOfBirth,
    placeOfBirth: kundli.placeOfBirth,
  };

  const onSubmit = async (values: KundliInput) => {
    if (!token || !id) return;
    setSubmitError(null);

    const changes: Partial<KundliInput> = {};
    for (const field of FIELDS) {
      const next = values[field].trim();
      if (next !== current[field]) changes[field] = next;
    }
    if (Object.keys(changes).length === 0) {
      router.back();
      return;
    }

    try {
      await updateKundli(token, id, changes);
      reload();
      router.back();
    } catch (err) {
      setSubmitError(
        err instanceof ApiError && err.status === 422
          ? "Some details look invalid. Please check them and try again."
          : err instanceof ApiError && err.status === 403
            ? "You do not have permission to edit this kundli."
            : "Failed to save changes. Please try again.",
      );
    }
  };

  return (
    <KundliFormNative
      initialValues={current}
      submitLabel="Save changes"
      submittingLabel="Saving…"
      onSubmit={onSubmit}
      submitError={submitError}
    />
  );
}
