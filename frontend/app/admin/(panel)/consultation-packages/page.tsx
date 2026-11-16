"use client";

import { useEffect, useState } from "react";

import { SectionHeading } from "@/components/ui/SectionHeading";
import type { AdminConsultationPackage } from "@/types/consultation-package";

const API = "/api/admin/consultation-packages";
const inputClass = "rounded border border-black/15 px-3 py-2 dark:border-white/20";
const buttonClass = "rounded border border-black/15 px-3 py-1.5 text-sm disabled:opacity-50 dark:border-white/20";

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
      <label className="flex flex-col gap-1 text-sm font-medium">
        Title
        <input
          data-testid={testId("title")}
          type="text"
          value={draft.title}
          onChange={(event) => set("title")(event.target.value)}
          className={inputClass}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Price (INR)
        <input
          data-testid={testId("price")}
          type="number"
          min="0"
          step="1"
          value={draft.price}
          onChange={(event) => set("price")(event.target.value)}
          className={inputClass}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Duration
        <input
          data-testid={testId("duration")}
          type="text"
          value={draft.duration}
          onChange={(event) => set("duration")(event.target.value)}
          className={inputClass}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Scope
        <input
          data-testid={testId("scope")}
          type="text"
          value={draft.scope}
          onChange={(event) => set("scope")(event.target.value)}
          className={inputClass}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium md:col-span-2">
        Summary
        <textarea
          data-testid={testId("summary")}
          rows={2}
          value={draft.summary}
          onChange={(event) => set("summary")(event.target.value)}
          className={inputClass}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium md:col-span-2">
        Included points (one per line)
        <textarea
          data-testid={testId("includes")}
          rows={3}
          value={draft.includes}
          onChange={(event) => set("includes")(event.target.value)}
          className={inputClass}
        />
      </label>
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
      className="flex flex-col gap-3 rounded border border-black/10 p-4 dark:border-white/15"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-xs text-foreground/60">
          {String(position + 1).padStart(2, "0")} &middot; {pkg.id}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            aria-label={`Move ${pkg.title} up`}
            data-testid={`package-move-up-${pkg.id}`}
            disabled={busy || position === 0}
            onClick={() => onMove(pkg.id, -1)}
            className={buttonClass}
          >
            ↑
          </button>
          <button
            type="button"
            aria-label={`Move ${pkg.title} down`}
            data-testid={`package-move-down-${pkg.id}`}
            disabled={busy || position === total - 1}
            onClick={() => onMove(pkg.id, 1)}
            className={buttonClass}
          >
            ↓
          </button>
        </div>
      </div>

      <PackageFields draft={draft} onChange={setDraft} testId={(field) => `package-${field}-${pkg.id}`} />

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex items-center gap-3">
        <button
          type="button"
          data-testid={`package-save-${pkg.id}`}
          disabled={busy || !payload}
          onClick={handleSave}
          className="rounded bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
        >
          Save changes
        </button>
        {confirmingDelete ? (
          <>
            <button
              type="button"
              data-testid={`package-delete-confirm-${pkg.id}`}
              disabled={busy}
              onClick={handleDelete}
              className="rounded bg-red-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              Delete &ldquo;{pkg.title}&rdquo; permanently
            </button>
            <button type="button" onClick={() => setConfirmingDelete(false)} className="text-sm underline underline-offset-4">
              Keep it
            </button>
          </>
        ) : (
          <button
            type="button"
            data-testid={`package-delete-${pkg.id}`}
            disabled={busy}
            onClick={() => setConfirmingDelete(true)}
            className={buttonClass}
          >
            Delete
          </button>
        )}
      </div>
    </li>
  );
}

/**
 * Admin consultation-package management: edit, add, delete and reorder the
 * cards shown on /contact-us and the home page. Local state is updated only
 * after the server confirms each change.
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
      <SectionHeading
        title="Consultations"
        subtitle="The consultation cards shown on the Contact Us page and the home page. Changes go live immediately."
        action={
          !showForm && (
            <button
              type="button"
              data-testid="package-add-toggle"
              onClick={() => setShowForm(true)}
              className="rounded bg-foreground px-4 py-2 text-sm font-medium text-background"
            >
              Add New
            </button>
          )
        }
      />

      {showForm && (
        <div className="flex flex-col gap-3 rounded border border-black/10 p-4 dark:border-white/15">
          <PackageFields draft={newDraft} onChange={setNewDraft} testId={(field) => `package-new-${field}`} />
          {submitError && <p className="text-sm text-red-600">{submitError}</p>}
          <div className="flex gap-3">
            <button
              type="button"
              data-testid="package-new-submit"
              disabled={busy || !newPayload}
              onClick={handleCreate}
              className="rounded bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
            >
              Add package
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="text-sm underline underline-offset-4">
              Cancel
            </button>
          </div>
        </div>
      )}

      {isLoading && <p className="text-sm text-foreground/60">Loading...</p>}
      {loadError && <p className="text-sm text-red-600">{loadError}</p>}
      {listError && <p className="text-sm text-red-600">{listError}</p>}

      {!isLoading && !loadError && packages.length === 0 && (
        <p className="text-sm text-foreground/60">
          No consultation packages yet. Add one to show it on the Contact Us page.
        </p>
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
