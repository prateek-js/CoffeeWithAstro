"use client";

import { useEffect, useState } from "react";

import { AdminPageHeader, AdminSection, EmptyState, FormField, Notice, PageLoading } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import type { AdminConsultationPackage } from "@/types/consultation-package";

const API = "/api/admin/consultation-packages";

interface Draft {
  title: string;
  price: string;
  duration: string;
  scope: string;
  summary: string;
  includes: string;
}

interface PackagePayload {
  title: string;
  price_inr: number;
  duration: string;
  scope: string;
  summary: string;
  includes: string[];
}

const EMPTY_DRAFT: Draft = { title: "", price: "", duration: "", scope: "", summary: "", includes: "" };

function draftFrom(pkg: AdminConsultationPackage): Draft {
  return {
    title: pkg.title,
    price: String(pkg.price_inr),
    duration: pkg.duration,
    scope: pkg.scope,
    summary: pkg.summary,
    includes: pkg.includes.join("\n"),
  };
}

function toPayload(draft: Draft): PackagePayload | null {
  const price = Number(draft.price);
  const valid =
    draft.title.trim() &&
    draft.duration.trim() &&
    draft.scope.trim() &&
    draft.summary.trim() &&
    draft.price.trim() !== "" &&
    Number.isInteger(price) &&
    price >= 0;
  if (!valid) return null;
  return {
    title: draft.title.trim(),
    price_inr: price,
    duration: draft.duration.trim(),
    scope: draft.scope.trim(),
    summary: draft.summary.trim(),
    includes: draft.includes
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean),
  };
}

function PackageFields({
  draft,
  onChange,
  testId,
}: {
  draft: Draft;
  onChange: (next: Draft) => void;
  testId: (field: string) => string;
}) {
  const set = (field: keyof Draft) => (value: string) => onChange({ ...draft, [field]: value });
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <FormField label="Title" htmlFor={testId("title")}>
        <Input
          id={testId("title")}
          data-testid={testId("title")}
          type="text"
          value={draft.title}
          onChange={(event) => set("title")(event.target.value)}
        />
      </FormField>
      <FormField label="Price (INR)" htmlFor={testId("price")}>
        <Input
          id={testId("price")}
          data-testid={testId("price")}
          type="number"
          min="0"
          step="1"
          value={draft.price}
          onChange={(event) => set("price")(event.target.value)}
        />
      </FormField>
      <FormField label="Duration" htmlFor={testId("duration")}>
        <Input
          id={testId("duration")}
          data-testid={testId("duration")}
          type="text"
          value={draft.duration}
          onChange={(event) => set("duration")(event.target.value)}
        />
      </FormField>
      <FormField label="Scope" htmlFor={testId("scope")}>
        <Input
          id={testId("scope")}
          data-testid={testId("scope")}
          type="text"
          value={draft.scope}
          onChange={(event) => set("scope")(event.target.value)}
        />
      </FormField>
      <div className="md:col-span-2">
        <FormField label="Summary" htmlFor={testId("summary")}>
          <textarea
            id={testId("summary")}
            data-testid={testId("summary")}
            rows={2}
            value={draft.summary}
            onChange={(event) => set("summary")(event.target.value)}
            className="lofi-target rounded-md border border-border bg-surface px-3 py-2 text-foreground outline-none transition-colors focus:border-primary"
          />
        </FormField>
      </div>
      <div className="md:col-span-2">
        <FormField label="Included points (one per line)" htmlFor={testId("includes")}>
          <textarea
            id={testId("includes")}
            data-testid={testId("includes")}
            rows={3}
            value={draft.includes}
            onChange={(event) => set("includes")(event.target.value)}
            className="lofi-target rounded-md border border-border bg-surface px-3 py-2 text-foreground outline-none transition-colors focus:border-primary"
          />
        </FormField>
      </div>
    </div>
  );
}

function PackageRow({
  pkg,
  position,
  total,
  busy,
  onSave,
  onDelete,
  onMove,
}: {
  pkg: AdminConsultationPackage;
  position: number;
  total: number;
  busy: boolean;
  onSave: (id: string, payload: PackagePayload) => Promise<string | null>;
  onDelete: (id: string) => Promise<string | null>;
  onMove: (id: string, direction: -1 | 1) => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => draftFrom(pkg));
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const payload = toPayload(draft);

  async function handleSave() {
    if (!payload) return;
    setError(null);
    setError(await onSave(pkg.id, payload));
  }

  async function handleDelete() {
    setError(null);
    const failure = await onDelete(pkg.id);
    if (failure) {
      setError(failure);
      setConfirmingDelete(false);
    }
  }

  return (
    <li
      data-testid={`package-row-${pkg.id}`}
      className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-sm"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-xs text-foreground/60">
          {String(position + 1).padStart(2, "0")} &middot; {pkg.id}
        </span>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Move ${pkg.title} up`}
            data-testid={`package-move-up-${pkg.id}`}
            disabled={busy || position === 0}
            onClick={() => onMove(pkg.id, -1)}
          >
            ↑
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Move ${pkg.title} down`}
            data-testid={`package-move-down-${pkg.id}`}
            disabled={busy || position === total - 1}
            onClick={() => onMove(pkg.id, 1)}
          >
            ↓
          </Button>
        </div>
      </div>

      <PackageFields draft={draft} onChange={setDraft} testId={(field) => `package-${field}-${pkg.id}`} />

      {error && <Notice tone="danger">{error}</Notice>}

      <div className="flex items-center gap-3">
        <Button
          type="button"
          data-testid={`package-save-${pkg.id}`}
          disabled={busy || !payload}
          onClick={handleSave}
        >
          Save changes
        </Button>
        {confirmingDelete ? (
          <>
            <Button
              type="button"
              variant="danger"
              data-testid={`package-delete-confirm-${pkg.id}`}
              disabled={busy}
              onClick={handleDelete}
            >
              Delete &ldquo;{pkg.title}&rdquo; permanently
            </Button>
            <Button type="button" variant="ghost" onClick={() => setConfirmingDelete(false)}>
              Keep it
            </Button>
          </>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid={`package-delete-${pkg.id}`}
            disabled={busy}
            onClick={() => setConfirmingDelete(true)}
          >
            Delete
          </Button>
        )}
      </div>
    </li>
  );
}

/**
 * Admin consultation-package management: edit, add, delete and reorder the
 * cards shown on /contact-us and the home page. Local state is updated only
 * after the server confirms each change.
 *
 * Styled from the shared admin kit (Task 7 of the admin portal UI cleanup)
 * — `AdminPageHeader`, `AdminSection` (the add form), `FormField` + `Input`,
 * `Button`/`Notice`, `PageLoading` and `EmptyState` — with no per-page
 * style constants. Deliberately kept as-is: the reorder and inline-editing
 * controls keep their behaviour and test ids exactly (per the task
 * ruling), with their one-off `buttonClass`/solid-dark styling mapped onto
 * the shared `Button` variants (`outline` for the small icon/delete
 * buttons, `danger` for the confirmed delete — the same destructive
 * semantics as the old hardcoded palette button, now token-backed); the
 * textareas are not kit primitives, so they keep a plain token-styled
 * className (the same classes `Input` renders, as Task 6's `SchemaEditor`
 * does).
 */
export default function AdminConsultationPackagesPage() {
  const [packages, setPackages] = useState<AdminConsultationPackage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [newDraft, setNewDraft] = useState<Draft>(EMPTY_DRAFT);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const newPayload = toPayload(newDraft);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch(API);
        if (!response.ok) {
          if (!cancelled) setLoadError("Failed to load consultation packages.");
          return;
        }
        const data = (await response.json()) as AdminConsultationPackage[];
        if (!cancelled) setPackages(data);
      } catch {
        if (!cancelled) setLoadError("Failed to load consultation packages.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleCreate() {
    if (!newPayload) return;
    setSubmitError(null);
    setBusy(true);
    try {
      const response = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newPayload),
      });
      if (!response.ok) {
        setSubmitError("Failed to add package. Please try again.");
        return;
      }
      const created = (await response.json()) as AdminConsultationPackage;
      setPackages((current) => [...current, created]);
      setNewDraft(EMPTY_DRAFT);
      setShowForm(false);
    } catch {
      setSubmitError("Failed to add package. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSave(id: string, payload: PackagePayload): Promise<string | null> {
    setBusy(true);
    try {
      const response = await fetch(`${API}/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) return "Failed to save package. Please try again.";
      const updated = (await response.json()) as AdminConsultationPackage;
      setPackages((current) => current.map((pkg) => (pkg.id === id ? updated : pkg)));
      return null;
    } catch {
      return "Failed to save package. Please try again.";
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string): Promise<string | null> {
    setBusy(true);
    try {
      const response = await fetch(`${API}/${id}`, { method: "DELETE" });
      if (!response.ok) return "Failed to delete package. Please try again.";
      setPackages((current) => current.filter((pkg) => pkg.id !== id));
      return null;
    } catch {
      return "Failed to delete package. Please try again.";
    } finally {
      setBusy(false);
    }
  }

  async function handleMove(id: string, direction: -1 | 1) {
    const from = packages.findIndex((pkg) => pkg.id === id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= packages.length) return;
    const ids = packages.map((pkg) => pkg.id);
    [ids[from], ids[to]] = [ids[to], ids[from]];

    setListError(null);
    setBusy(true);
    try {
      const response = await fetch(`${API}/order`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      if (!response.ok) {
        setListError("Failed to reorder packages. Please try again.");
        return;
      }
      setPackages((await response.json()) as AdminConsultationPackage[]);
    } catch {
      setListError("Failed to reorder packages. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Consultations"
        description="The consultation cards shown on the Contact Us page and the home page. Changes go live immediately."
        action={
          !showForm && (
            <Button
              type="button"
              data-testid="package-add-toggle"
              onClick={() => setShowForm(true)}
            >
              Add New
            </Button>
          )
        }
      />

      {showForm && (
        <AdminSection>
          {/* A real form with a real submit button, so pressing Enter in a
              field performs implicit submission (a11y review follow-up,
              round 1: this form has 4 blocking inputs + 2 textareas, and
              the spec's implicit-submission algorithm requires a default
              submit button when there is more than one blocking field — the
              first version had none and both buttons were type="button", so
              Enter still did nothing in real browsers). The Add button is
              that default button (type="submit", no onClick): every path —
              Enter in a field, or clicking Add — funnels into the form's
              onSubmit exactly once. Cancel stays type="button" so it never
              submits. */}
          <form
            className="flex flex-col gap-3"
            data-testid="package-add-form"
            onSubmit={(event) => {
              event.preventDefault();
              void handleCreate();
            }}
          >
            <PackageFields draft={newDraft} onChange={setNewDraft} testId={(field) => `package-new-${field}`} />
            {submitError && <Notice tone="danger">{submitError}</Notice>}
            <div className="flex gap-3">
              <Button
                type="submit"
                data-testid="package-new-submit"
                disabled={busy || !newPayload}
              >
                Add package
              </Button>
              <Button type="button" variant="ghost" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </AdminSection>
      )}

      {isLoading && <PageLoading />}
      {loadError && <Notice tone="danger">{loadError}</Notice>}
      {listError && <Notice tone="danger">{listError}</Notice>}

      {!isLoading && !loadError && packages.length === 0 && (
        <EmptyState
          title="No consultation packages yet."
          description="Add one to show it on the Contact Us page."
        />
      )}

      <ul className="flex flex-col gap-4">
        {packages.map((pkg, position) => (
          <PackageRow
            key={pkg.id}
            pkg={pkg}
            position={position}
            total={packages.length}
            busy={busy}
            onSave={handleSave}
            onDelete={handleDelete}
            onMove={handleMove}
          />
        ))}
      </ul>
    </div>
  );
}
