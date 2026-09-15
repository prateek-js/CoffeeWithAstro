"use client";

import { useEffect, useState } from "react";

import { SectionHeading } from "@/components/ui/SectionHeading";

/**
 * Admin app-settings view (Task E).
 *
 * Single-field editor for the singleton `AppSettings` row. Mirrors
 * `app/admin/(panel)/users/page.tsx`'s optimistic-on-success PATCH style,
 * simplified to one input: change the number, click save, PATCH
 * `/api/admin/settings`. Free-tier users hit the new limit on their next
 * `POST /api/kundli` (no cache between the admin edit and enforcement).
 */
export default function AdminSettingsPage() {
  const [maxFreeKundlis, setMaxFreeKundlis] = useState<number | null>(null);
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

  async function handleSave() {
    if (maxFreeKundlis === null) return;

    setIsSaving(true);
    setSaveError(null);
    setSaveSuccess(false);

    try {
      const response = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maxFreeKundlis }),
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
      setSaveSuccess(true);
    } catch {
      setSaveError("Failed to save settings.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <SectionHeading
        title="Settings"
        subtitle="App-wide settings. Changes apply to the next matching request — no deploy needed."
      />

      {isLoading && <p className="text-sm text-foreground/60">Loading...</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {!isLoading && !error && maxFreeKundlis !== null && (
        <div className="flex max-w-md flex-col gap-2">
          <label
            htmlFor="max-free-kundlis"
            className="text-sm font-semibold text-foreground"
          >
            Max saved charts on the free plan
          </label>
          <p className="text-xs text-foreground/60">
            Free-tier users cannot save more birth charts than this. Premium
            users are never limited.
          </p>
          <div className="flex items-center gap-3">
            <input
              id="max-free-kundlis"
              data-testid="max-free-kundlis-input"
              type="number"
              min={1}
              max={1000}
              value={maxFreeKundlis}
              disabled={isSaving}
              onChange={(event) => {
                setSaveSuccess(false);
                const next = Number(event.target.value);
                setMaxFreeKundlis(
                  Number.isInteger(next) && next > 0 ? next : null,
                );
              }}
              className="w-24 rounded border border-black/10 bg-background px-2 py-1 dark:border-white/15"
            />
            <button
              type="button"
              data-testid="settings-save-button"
              onClick={handleSave}
              disabled={isSaving || maxFreeKundlis === null}
              className="rounded border border-black/10 bg-background px-3 py-1 text-sm font-semibold disabled:opacity-50 dark:border-white/15"
            >
              {isSaving ? "Saving..." : "Save"}
            </button>
          </div>
          {saveError && <p className="text-sm text-red-600">{saveError}</p>}
          {saveSuccess && (
            <p className="text-sm text-green-700" data-testid="settings-save-success">
              Saved.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
