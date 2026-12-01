"use client";

import { useEffect, useState } from "react";

import { AdminPageHeader, FormField, Notice, PageLoading } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

/**
 * Admin app-settings view (Task E).
 *
 * Single-field editor for the singleton `AppSettings` row. Mirrors
 * `app/admin/(panel)/users/page.tsx`'s optimistic-on-success PATCH style,
 * simplified to one input: change the number, click save, PATCH
 * `/api/admin/settings`. Free-tier users hit the new limit on their next
 * `POST /api/kundli` (no cache between the admin edit and enforcement).
 *
 * Styled from the shared admin kit (Task 6 of the admin portal UI
 * cleanup) — `AdminPageHeader`, `FormField` + `Input`, `Button`,
 * `Notice` and `PageLoading` — with no per-page style constants. The
 * field hint that used to sit between label and control moves into
 * `FormField`'s `hint` slot (same text, now under the control as the kit
 * renders it).
 *
 * The input keeps its RAW text in local state and the numeric value is
 * derived only at save time (a11y review follow-up): coercing an empty
 * field straight to `null` used to flip the `maxFreeKundlis !== null`
 * render gate and unmount the editor mid-edit, destroying focus. An
 * invalid/empty draft simply disables Save instead, exactly like the old
 * `null` gate did — the editor just stays on screen.
 */
export default function AdminSettingsPage() {
  const [maxFreeKundlis, setMaxFreeKundlis] = useState<number | null>(null);
  // The input's raw text; `null` = "still showing the loaded server value,
  // not yet edited". Kept as a string so clearing the field (`""`) leaves
  // the editor mounted — only Save is disabled.
  const [maxFreeText, setMaxFreeText] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/admin/settings");

        if (!response.ok) {
          if (!cancelled) setError("Failed to load settings.");
          return;
        }

        const data = (await response.json()) as { maxFreeKundlis: number };
        if (!cancelled) setMaxFreeKundlis(data.maxFreeKundlis);
      } catch {
        if (!cancelled) setError("Failed to load settings.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  // Same validity predicate the old null-based gate used; evaluated at
  // save time instead of keystroke time.
  const parsedMaxFree =
    maxFreeText === null ? maxFreeKundlis : Number(maxFreeText);
  const maxFreeKundlisDraft =
    Number.isInteger(parsedMaxFree) && (parsedMaxFree as number) > 0
      ? (parsedMaxFree as number)
      : null;

  async function handleSave() {
    if (maxFreeKundlisDraft === null || maxFreeKundlis === null) return;

    setIsSaving(true);
    setSaveError(null);
    setSaveSuccess(false);

    try {
      const response = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maxFreeKundlis: maxFreeKundlisDraft }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as
          | { fields?: { maxFreeKundlis?: string } }
          | null;
        setSaveError(
          body?.fields?.maxFreeKundlis ?? "Failed to save settings.",
        );
        return;
      }

      const data = (await response.json()) as { maxFreeKundlis: number };
      setMaxFreeKundlis(data.maxFreeKundlis);
      setMaxFreeText(null);
      setSaveSuccess(true);
    } catch {
      setSaveError("Failed to save settings.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Settings"
        description="App-wide settings. Changes apply to the next matching request — no deploy needed."
      />

      {isLoading && <PageLoading />}
      {error && <Notice tone="danger">{error}</Notice>}

      {!isLoading && !error && maxFreeKundlis !== null && (
        <div className="flex max-w-md flex-col gap-3">
          <FormField
            label="Max saved charts on the free plan"
            htmlFor="max-free-kundlis"
            hint="Free-tier users cannot save more birth charts than this. Premium users are never limited."
          >
            <Input
              id="max-free-kundlis"
              data-testid="max-free-kundlis-input"
              type="number"
              min={1}
              max={1000}
              value={maxFreeText ?? maxFreeKundlis}
              disabled={isSaving}
              onChange={(event) => {
                setSaveSuccess(false);
                // Keep the raw text ("" included) so the editor stays
                // mounted; validity is applied at save time below.
                setMaxFreeText(event.target.value);
              }}
              className="w-24"
            />
          </FormField>

          <div>
            <Button
              type="button"
              variant="outline"
              data-testid="settings-save-button"
              onClick={handleSave}
              disabled={isSaving || maxFreeKundlisDraft === null}
            >
              {isSaving ? "Saving..." : "Save"}
            </Button>
          </div>

          {saveError && <Notice tone="danger">{saveError}</Notice>}
          {saveSuccess && (
            <p
              className="text-sm text-success"
              data-testid="settings-save-success"
            >
              Saved.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
