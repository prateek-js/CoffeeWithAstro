"use client";

import { useEffect, useState } from "react";

import { AdminPageHeader, Notice, PageLoading } from "@/components/admin/ui";
import { Badge } from "@/components/ui/Badge";
import type { FeatureMode } from "@/lib/feature-flags";

/**
 * Admin feature-flags view (TASK-039).
 *
 * One row per registered flag with a mode selector (Free / Premium /
 * Disabled / Hidden). Each change PATCHes `/api/admin/feature-flags`
 * immediately - there is no save button, because a flag is a live switch -
 * and the row is replaced from the server's response so the page always shows
 * what is really stored. "Reset to default" removes the override.
 *
 * Styled from the shared admin kit (Task 8 of the admin portal UI cleanup)
 * — `AdminPageHeader`, `PageLoading` and `Notice` — with no per-page style
 * constants. Per-page choices:
 *   - The grouped layout stays a `<section aria-label={group}>` per group
 *     (the page test resolves groups by their `region` role, so the kit's
 *     div-based `AdminSection` cannot replace them), with one flag card
 *     `<li>` per flag — already token-styled, so only the header/notice
 *     chrome above them converts.
 *   - The per-flag mode `<select>` is a state-changing control (ruling
 *     R7): element kind, handler and test id stay exactly; only its
 *     className moves to the same token classes the other converted
 *     pages' selects use. The mode is therefore NOT a `StatusBadge` —
 *     that component is for read-only labels only, and there is no
 *     display-only mode pill on this page.
 *   - The single-platform pill ("Web only" / "Mobile only") becomes the
 *     shared `Badge` (neutral) — the token-backed pill `StatusBadge`
 *     itself wraps, and unlike `StatusBadge` it forwards DOM props, so
 *     the pinned `feature-flag-platform-*` test ids survive.
 *   - The "No feature flags are registered." empty state keeps the
 *     plain-`<p>` house style of the Task 6/7 conversions (the wording
 *     is pinned by the page test; `EmptyState` would restyle rather than
 *     reword it, so the plainer sibling is kept for consistency).
 */

interface AdminFlag {
  key: string;
  label: string;
  description: string;
  group: string;
  platforms: ("web" | "mobile")[];
  note: string | null;
  allowedModes: FeatureMode[];
  defaultMode: FeatureMode;
  mode: FeatureMode;
  overridden: boolean;
  updatedAt: string | null;
}

const MODE_OPTIONS: { value: FeatureMode; label: string; help: string }[] = [
  { value: "FREE", label: "Free", help: "Available to every user." },
  { value: "PREMIUM", label: "Premium", help: "Available to Premium users; everyone else sees an upgrade prompt." },
  { value: "DISABLED", label: "Disabled", help: "Still visible, but switched off with a \"temporarily unavailable\" notice." },
  { value: "HIDDEN", label: "Hidden", help: "Not shown anywhere in the app." },
];

export default function AdminFeatureFlagsPage() {
  const [flags, setFlags] = useState<AdminFlag[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [savedKey, setSavedKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/admin/feature-flags");
        if (!response.ok) {
          if (!cancelled) setError("Failed to load feature flags.");
          return;
        }
        const data = (await response.json()) as { flags: AdminFlag[]; groups: string[] };
        if (!cancelled) {
          setFlags(data.flags);
          setGroups(data.groups);
        }
      } catch {
        if (!cancelled) setError("Failed to load feature flags.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function update(key: string, mode: FeatureMode | null) {
    setSavingKey(key);
    setSavedKey(null);
    setRowErrors((previous) => {
      const { [key]: _removed, ...rest } = previous;
      return rest;
    });

    try {
      const response = await fetch("/api/admin/feature-flags", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, mode }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as
          | { fields?: { key?: string; mode?: string } }
          | null;
        setRowErrors((previous) => ({
          ...previous,
          [key]: body?.fields?.mode ?? body?.fields?.key ?? "Failed to save.",
        }));
        return;
      }

      const data = (await response.json()) as { flags: AdminFlag[]; groups: string[] };
      setFlags(data.flags);
      setGroups(data.groups);
      setSavedKey(key);
    } catch {
      setRowErrors((previous) => ({ ...previous, [key]: "Failed to save." }));
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Feature flags"
        description="Control each feature live, on web and mobile, with no deploy. Open apps pick up a change within about a minute."
      />

      {isLoading && <PageLoading />}
      {error && <Notice tone="danger">{error}</Notice>}

      {!isLoading && !error && flags.length === 0 && (
        <p className="text-sm text-foreground/60">No feature flags are registered.</p>
      )}

      {!isLoading &&
        !error &&
        groups.map((group) => (
          <section key={group} className="flex max-w-3xl flex-col gap-3" aria-label={group}>
            <h2 className="text-xs font-bold uppercase tracking-wider text-foreground/60">{group}</h2>
            <ul className="flex flex-col gap-4">
              {flags
                .filter((flag) => flag.group === group)
                .map((flag) => {
                  const selected = MODE_OPTIONS.find((option) => option.value === flag.mode);
                  const isSaving = savingKey === flag.key;
                  return (
                    <li
                      key={flag.key}
                      data-testid={`feature-flag-${flag.key}`}
                      className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-foreground">{flag.label}</h3>
                          {flag.platforms.length < 2 && (
                            <Badge data-testid={`feature-flag-platform-${flag.key}`}>
                              {flag.platforms[0] === "web" ? "Web only" : "Mobile only"}
                            </Badge>
                          )}
                        </div>
                        <code className="text-xs text-foreground/60">{flag.key}</code>
                        <p className="mt-1 text-sm text-foreground/70">{flag.description}</p>
                        {flag.note && <p className="mt-1 text-xs text-foreground/60">{flag.note}</p>}
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <label className="sr-only" htmlFor={`mode-${flag.key}`}>
                          Mode for {flag.label}
                        </label>
                        <select
                          id={`mode-${flag.key}`}
                          data-testid={`feature-flag-mode-${flag.key}`}
                          value={flag.mode}
                          disabled={isSaving}
                          onChange={(event) => update(flag.key, event.target.value as FeatureMode)}
                          className="lofi-target rounded-md border border-border bg-surface px-2 py-1 text-sm text-foreground outline-none transition-colors focus:border-primary"
                        >
                          {MODE_OPTIONS.filter((option) => flag.allowedModes.includes(option.value)).map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                              {option.value === flag.defaultMode ? " (default)" : ""}
                            </option>
                          ))}
                        </select>

                        {flag.overridden && (
                          <button
                            type="button"
                            data-testid={`feature-flag-reset-${flag.key}`}
                            disabled={isSaving}
                            onClick={() => update(flag.key, null)}
                            className="text-sm underline underline-offset-4 disabled:opacity-50"
                          >
                            Reset to default
                          </button>
                        )}

                        {isSaving && <span className="text-xs text-foreground/60">Saving...</span>}
                        {savedKey === flag.key && !isSaving && (
                          <span className="text-xs text-success" data-testid={`feature-flag-saved-${flag.key}`}>
                            Saved.
                          </span>
                        )}
                      </div>

                      {selected && <p className="text-xs text-foreground/60">{selected.help}</p>}
                      {rowErrors[flag.key] && <Notice tone="danger">{rowErrors[flag.key]}</Notice>}
                    </li>
                  );
                })}
            </ul>
          </section>
        ))}
    </div>
  );
}
