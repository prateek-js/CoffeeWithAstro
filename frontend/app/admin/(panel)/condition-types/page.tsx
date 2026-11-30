"use client";

import { useEffect, useState } from "react";

import { ConditionTypeForm } from "@/components/admin/ConditionTypeForm";
import { AdminPageHeader, Notice } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import type { ConditionType } from "@/types/rule-builder";

/**
 * Admin condition-types management page (Task 17).
 *
 * Lists every condition type via `GET /api/admin/condition-types` (a proxy
 * to FastAPI's existing `GET /condition-types` — no new backend endpoint),
 * plus an "Add New" toggle that reveals `ConditionTypeForm` (name input +
 * JSON param-schema textarea, per plan.md's description). On successful
 * creation the new item is merged into local state and the list is
 * re-sorted by name — no full refetch needed.
 *
 * Styled from the shared admin kit (Task 6 of the admin portal UI
 * cleanup) — `AdminPageHeader`, `Button` and `Notice`, with token-styled
 * list rows — with no per-page style constants. The "Loading..." /
 * "No condition types yet." wordings are pinned by the page's smoke test,
 * so they stay as plain token-styled text instead of `PageLoading` /
 * `EmptyState`.
 */
export default function AdminConditionTypesPage() {
  const [conditionTypes, setConditionTypes] = useState<ConditionType[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/admin/condition-types");
        if (!response.ok) {
          if (!cancelled) setError("Failed to load condition types.");
          return;
        }
        const data = (await response.json()) as ConditionType[];
        if (!cancelled) setConditionTypes(data);
      } catch {
        if (!cancelled) setError("Failed to load condition types.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  function handleCreated(created: ConditionType) {
    setConditionTypes((previous) =>
      [...previous, created].sort((a, b) => a.name.localeCompare(b.name)),
    );
    setShowForm(false);
  }

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Condition Types"
        action={
          !showForm && (
            <Button
              type="button"
              onClick={() => setShowForm(true)}
              data-testid="add-condition-type-button"
            >
              Add New
            </Button>
          )
        }
      />

      {showForm && (
        <ConditionTypeForm onCreated={handleCreated} onCancel={() => setShowForm(false)} />
      )}

      {isLoading && <p className="text-sm text-foreground/60">Loading...</p>}
      {error && <Notice tone="danger">{error}</Notice>}

      {!isLoading && !error && conditionTypes.length === 0 && (
        <p className="text-sm text-foreground/60">No condition types yet.</p>
      )}

      <ul className="flex flex-col gap-3" data-testid="condition-types-list">
        {conditionTypes.map((conditionType) => (
          <li
            key={conditionType.id}
            className="rounded-xl border border-border bg-surface p-4 shadow-sm"
          >
            <div className="flex items-baseline justify-between gap-4">
              <span className="font-medium">{conditionType.name}</span>
              <span className="text-xs text-foreground/60">{conditionType.slug}</span>
            </div>
            <pre className="mt-2 overflow-x-auto rounded-md bg-surface-muted p-2 text-xs">
              {JSON.stringify(conditionType.param_schema, null, 2)}
            </pre>
          </li>
        ))}
      </ul>
    </div>
  );
}
