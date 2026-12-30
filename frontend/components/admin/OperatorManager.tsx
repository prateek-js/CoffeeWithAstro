"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";

import { SectionHeading } from "@/components/ui/SectionHeading";
import type { AdminOperatorAuditEvent, AdminOperatorSummary } from "@/types/admin";

const inputClass =
  "rounded border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const secondaryButtonClass =
  "min-h-10 rounded border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50";
const primaryButtonClass =
  "min-h-10 rounded bg-foreground px-4 py-2 text-sm font-medium text-background hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50";

type DialogState =
  | { kind: "confirm"; operator: AdminOperatorSummary; action: "reset_password" | "disable" | "enable" }
  | { kind: "credential"; operatorId: string; login: string; password: string; source: "created" | "reset"; copied: boolean }
  | { kind: "history"; operator: AdminOperatorSummary };

type ListResult = { kind: "operators"; operators: AdminOperatorSummary[] } | { kind: "unauthorized" };
type RowOperation = "reset_password" | "disable" | "enable";
const PAGE_SIZE = 10;

async function fetchOperatorList(): Promise<ListResult> {
  const response = await fetch("/api/admin/operators", { credentials: "same-origin", cache: "no-store" });
  if (response.status === 401) return { kind: "unauthorized" };
  if (!response.ok) throw new Error("list_unavailable");
  const data = (await response.json()) as { operators?: unknown };
  if (!Array.isArray(data.operators)) throw new Error("invalid_list");
  return { kind: "operators", operators: data.operators as AdminOperatorSummary[] };
}

async function responseBody(response: Response): Promise<Record<string, unknown>> {
  const value = await response.json().catch(() => ({}));
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function messageFrom(body: Record<string, unknown>, fallback: string): string {
  if (body.error === "operator_unavailable") return fallback;
  return typeof body.message === "string" && body.message.length > 0 ? body.message : fallback;
}

function utcTime(value: string): string {
  return new Date(value).toISOString().replace("T", " ").replace("Z", " UTC");
}

export function OperatorManager({
  initialOperators,
  currentActorId,
}: {
  initialOperators?: AdminOperatorSummary[];
  currentActorId: string;
}) {
  const router = useRouter();
  const [operators, setOperators] = useState<AdminOperatorSummary[]>(initialOperators ?? []);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(initialOperators === undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [login, setLogin] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<Record<string, RowOperation>>({});
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [copying, setCopying] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [history, setHistory] = useState<AdminOperatorAuditEvent[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const loginRef = useRef<HTMLInputElement>(null);
  const provisionTriggerRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const creatingRef = useRef(false);
  const loadingRef = useRef(false);
  const pendingRef = useRef(new Set<string>());
  const copyingRef = useRef(false);
  const historySequenceRef = useRef(0);

  useEffect(() => {
    if (initialOperators !== undefined) return;
    let active = true;
    void fetchOperatorList().then((result) => {
      if (!active) return;
      if (result.kind === "unauthorized") {
        router.replace("/admin/login");
        return;
      }
      setOperators(result.operators);
      setLoading(false);
    }).catch(() => {
      if (!active) return;
      setLoadError("Could not load operators. Refresh the list to try again.");
      setLoading(false);
    });
    return () => { active = false; };
  }, [initialOperators, router]);

  useEffect(() => {
    if (showCreate) loginRef.current?.focus();
  }, [showCreate]);

  useEffect(() => {
    const modal = dialogRef.current;
    if (!modal) return;
    if (dialog) {
      if (!modal.open) {
        if (typeof modal.showModal === "function") modal.showModal();
        else modal.setAttribute("open", "");
      }
      modal.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    } else if (modal.open) {
      if (typeof modal.close === "function") modal.close();
      else modal.removeAttribute("open");
      if (restoreFocusRef.current?.isConnected) restoreFocusRef.current.focus();
      else searchRef.current?.focus();
    }
  }, [dialog]);

  useEffect(() => {
    if (dialog) return;
    const handler = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "/") return;
      const target = event.target as HTMLElement | null;
      if (target?.matches("input, textarea, select, [contenteditable='true']")) return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [dialog]);


  function resetFilters() {
    setSearch("");
    setStatus("ALL");
    setPage(1);
    searchRef.current?.focus();
  }

  async function refresh(clearCredential = false) {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    if (clearCredential) setDialog(null);
    try {
      const result = await fetchOperatorList();
      if (result.kind === "unauthorized") {
        router.replace("/admin/login");
        return;
      }
      setOperators(result.operators);
      setLoadError(null);
    } catch {
      setLoadError("Could not refresh operators. Try again.");
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }

  function openCreate() {
    setFormError(null);
    setShowCreate(true);
  }

  function cancelCreate() {
    setShowCreate(false);
    setFormError(null);
    provisionTriggerRef.current?.focus();
  }

  async function provision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creatingRef.current) return;
    if (!login.trim()) {
      setFormError("Enter an operator login.");
      loginRef.current?.focus();
      return;
    }
    creatingRef.current = true;
    setCreating(true);
    setFormError(null);
    try {
      const response = await fetch("/api/admin/operators", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          login: login.trim(),
          ...(displayName.trim() ? { displayName: displayName.trim() } : {}),
        }),
      });
      const body = await responseBody(response);
      if (!response.ok) {
        setFormError(messageFrom(body, "Could not provision the operator. Try again."));
        return;
      }
      if (
        typeof body.id !== "string" || typeof body.login !== "string" ||
        typeof body.temporaryPassword !== "string" || body.temporaryPassword.length === 0
      ) {
        throw new Error("invalid_creation_response");
      }
      setDialog({
        kind: "credential", operatorId: body.id, login: body.login,
        password: body.temporaryPassword, source: "created", copied: false,
      });
      setLogin("");
      setDisplayName("");
      setShowCreate(false);
    } catch {
      setFormError("Could not provision the operator. Try again.");
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  }

  function startOperation(operator: AdminOperatorSummary, operation: RowOperation, trigger: HTMLElement) {
    if (pendingRef.current.has(operator.id)) return;
    restoreFocusRef.current = trigger;
    setDialog({ kind: "confirm", operator, action: operation });
  }

  function beginRowOperation(operator: AdminOperatorSummary, operation: RowOperation) {
    if (pendingRef.current.has(operator.id)) return;
    pendingRef.current.add(operator.id);
    setPending((current) => ({ ...current, [operator.id]: operation }));
    setRowErrors((current) => ({ ...current, [operator.id]: "" }));
    setDialog(null);
    void performRowOperation(operator, operation);
  }

  async function performRowOperation(operator: AdminOperatorSummary, operation: RowOperation) {
    try {
      const response = await fetch(`/api/admin/operators/${operator.id}/actions`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(operation === "reset_password"
          ? { action: "reset_password" }
          : { action: "set_disabled", disabled: operation === "disable" }),
      });
      const body = await responseBody(response);
      if (!response.ok) {
        if (response.status === 401) {
          router.replace("/admin/login");
          return;
        }
        setRowErrors((current) => ({
          ...current,
          [operator.id]: messageFrom(body, "Could not update the operator. Try again."),
        }));
        return;
      }
      if (operation === "reset_password") {
        if (typeof body.temporaryPassword !== "string" || !body.temporaryPassword) {
          throw new Error("invalid_reset_response");
        }
        setDialog({
          kind: "credential", operatorId: operator.id, login: operator.login,
          password: body.temporaryPassword, source: "reset", copied: false,
        });
      } else {
        if (typeof body.disabled !== "boolean") throw new Error("invalid_status_response");
        setOperators((current) => current.map((candidate) => candidate.id === operator.id
          ? { ...candidate, status: body.disabled ? "DISABLED" : "ENABLED" }
          : candidate));
      }
      if (operation !== "reset_password") await refresh();
    } catch {
      setRowErrors((current) => ({
        ...current,
        [operator.id]: "Could not update the operator. Try again.",
      }));
    } finally {
      pendingRef.current.delete(operator.id);
      setPending((current) => {
        const next = { ...current };
        delete next[operator.id];
        return next;
      });
    }
  }

  function openHistory(operator: AdminOperatorSummary, trigger: HTMLElement) {
    restoreFocusRef.current = trigger;
    setDialog({ kind: "history", operator });
    void loadHistory(operator);
  }

  async function loadHistory(operator: AdminOperatorSummary) {
    if (historyLoading) return;
    const sequence = ++historySequenceRef.current;
    setHistory([]);
    setHistoryError(null);
    setHistoryLoading(true);
    try {
      const response = await fetch(`/api/admin/operators/${operator.id}/audit`, { credentials: "same-origin" });
      if (response.status === 401) {
        router.replace("/admin/login");
        return;
      }
      const body = await responseBody(response);
      if (!response.ok || !Array.isArray(body.events)) throw new Error("audit_unavailable");
      if (sequence === historySequenceRef.current) {
        setHistory(body.events as AdminOperatorAuditEvent[]);
      }
    } catch {
      if (sequence === historySequenceRef.current) {
        setHistoryError("Audit history is unavailable. Try again.");
      }
    } finally {
      if (sequence === historySequenceRef.current) setHistoryLoading(false);
    }
  }

  function closeDialog() {
    const old = dialog;
    setDialog(null);
    ++historySequenceRef.current;
    if (old?.kind === "credential" && old.source === "reset" && old.operatorId === currentActorId) {
      router.replace("/admin/login");
    } else if (old?.kind === "credential") {
      void refresh(true);
    }
  }

  async function copyOnce() {
    if (dialog?.kind !== "credential" || dialog.copied || copyingRef.current) return;
    copyingRef.current = true;
    setCopying(true);
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(dialog.password);
      const password = dialog.password;
      setDialog((current) => current?.kind === "credential" && current.password === password
        ? { ...current, copied: true }
        : current);
    } catch {
      setCopyError("Select the password to copy it manually.");
    } finally {
      copyingRef.current = false;
      setCopying(false);
    }
  }

  const normalizedSearch = search.trim().toLowerCase();
  const filtered = operators
    .filter((operator) =>
      (!normalizedSearch || operator.login.includes(normalizedSearch) || (operator.name ?? "").toLowerCase().includes(normalizedSearch)) &&
      (status === "ALL" || operator.status === status),
    )
    .sort((a, b) => a.login.localeCompare(b.login));
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  useEffect(() => {
    setPage((current) => Math.min(current, totalPages));
  }, [totalPages]);

  const sortedLocation = Math.min(page, totalPages);
  const shown = filtered.slice((sortedLocation - 1) * PAGE_SIZE, sortedLocation * PAGE_SIZE);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <SectionHeading
        title="Admin operators"
        subtitle="Provision and manage standalone administrator accounts."
        action={(
          <button ref={provisionTriggerRef} type="button" className={primaryButtonClass} onClick={openCreate}>
            Provision operator
          </button>
        )}
      />

      {showCreate ? (
        <form onSubmit={provision} className="space-y-4 rounded-lg border border-border bg-surface-muted p-4" aria-busy={creating}>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="operator-login" className="flex items-center gap-1 text-sm font-medium">
                Operator login<span aria-hidden="true" className="text-danger">*</span>
              </label>
              <input
                ref={loginRef} id="operator-login" name="login" type="text" required aria-label="Operator login"
                maxLength={64} autoComplete="username" className={inputClass}
                value={login} onChange={(event) => { setLogin(event.target.value); setFormError(null); }}
                onBlur={() => { if (!login.trim()) setFormError("Enter an operator login."); }}
                aria-describedby="operator-login-hint" disabled={creating}
              />
              <p id="operator-login-hint" className="text-xs text-foreground/60">
                3–64 characters. Whitespace is trimmed and login is normalized to lowercase.
              </p>
            </div>
            <div className="space-y-1">
              <label htmlFor="operator-display-name" className="text-sm font-medium">Display name (optional)</label>
              <input
                id="operator-display-name" name="displayName" type="text" maxLength={120}
                autoComplete="off" className={inputClass} value={displayName}
                onChange={(event) => { setDisplayName(event.target.value); setFormError(null); }} disabled={creating}
              />
            </div>
          </div>
          <p className="text-sm text-foreground/70">
            A strong temporary password is generated securely and shown only once. Google is not required for operator sign-in.
          </p>
          {formError ? <p role="alert" className="text-sm text-danger">{formError}</p> : null}
          <div className="flex gap-2">
            <button type="submit" className={primaryButtonClass} disabled={creating}>
              {creating ? "Provisioning…" : "Create operator"}
            </button>
            <button type="button" className={secondaryButtonClass} onClick={cancelCreate} disabled={creating}>Cancel</button>
          </div>
        </form>
      ) : null}

      <div className="flex flex-col gap-3 md:flex-row md:items-end">
        <div className="flex-1">
          <label htmlFor="operator-search" className="text-sm font-medium">Search operators</label>
          <input
            ref={searchRef} id="operator-search" type="search" value={search}
            onChange={(event) => { setSearch(event.target.value); setPage(1); }}
            placeholder="Login or display name" className={`${inputClass} mt-1 w-full`}
          />
        </div>
        <div>
          <label htmlFor="operator-status" className="text-sm font-medium">Filter by status</label>
          <select
            id="operator-status" className={`${inputClass} mt-1 block w-full md:w-auto`} value={status}
            onChange={(event) => { setStatus(event.target.value); setPage(1); }}
          >
            <option value="ALL">All statuses</option>
            <option value="ENABLED">Enabled</option>
            <option value="DISABLED">Disabled</option>
          </select>
        </div>
        <button type="button" className={secondaryButtonClass} onClick={() => void refresh(true)} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh list"}
        </button>
      </div>

      {(status !== "ALL" || search.trim()) ? (
        <div className="flex flex-wrap items-center gap-2 text-xs" aria-label="Active filters">
          {status !== "ALL" ? <span className="rounded-full border border-border px-2 py-1">Status: {status === "ENABLED" ? "Enabled" : "Disabled"}</span> : null}
          {search.trim() ? <span className="rounded-full border border-border px-2 py-1">Search: {search.trim()}</span> : null}
          <button type="button" className="underline underline-offset-2" onClick={resetFilters}>Clear active filters</button>
        </div>
      ) : null}

      {loadError ? <p role="alert" className="text-sm text-danger">{loadError}</p> : null}
      <section className="overflow-x-auto rounded-lg border border-border bg-background" aria-label="Operator list">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-border bg-surface-muted text-foreground/70">
            <tr>
              <th scope="col" aria-sort="ascending" className="px-3 py-3 font-medium">Login (A–Z)</th>
              <th scope="col" className="px-3 py-3 font-medium">Display name</th>
              <th scope="col" className="px-3 py-3 font-medium">Status</th>
              <th scope="col" className="px-3 py-3 font-medium">Created (UTC)</th>
              <th scope="col" className="px-3 py-3 font-medium">Updated (UTC)</th>
              <th scope="col" className="px-3 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && operators.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-foreground/60" role="status">Loading operators…</td></tr>
            ) : null}
            {!loading && operators.length === 0 && filtered.length === 0 && !search && status === "ALL" ? (
              <tr><td colSpan={6} className="space-y-3 px-4 py-6 text-center">
                <p className="text-foreground/70">No operators provisioned yet.</p>
                <button type="button" className={primaryButtonClass} onClick={openCreate}>Provision the first operator</button>
              </td></tr>
            ) : null}
            {operators.length > 0 && filtered.length === 0 ? (
              <tr><td colSpan={6} className="space-y-3 px-4 py-6 text-center">
                <p className="text-foreground/70">No operators match the current filters.</p>
                <button type="button" className={secondaryButtonClass} onClick={resetFilters}>Clear filters</button>
              </td></tr>
            ) : null}
            {shown.map((operator) => (
              <tr key={operator.id} className="border-t border-border">
                <td className="px-3 py-3 font-mono text-xs">
                  <button
                    type="button"
                    className="text-left underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-accent"
                    title={`Show history for ${operator.login}`}
                    aria-label={`Show history for ${operator.login}`}
                    onClick={(event) => openHistory(operator, event.currentTarget)}
                  >
                    {operator.login} <span aria-hidden="true">›</span>
                  </button>
                </td>
                <td className="px-3 py-3">{operator.name ?? "—"}</td>
                <td className="px-3 py-3">{operator.status === "ENABLED" ? "Enabled" : "Disabled"}</td>
                <td className="px-3 py-3 text-xs text-foreground/60"><time dateTime={operator.createdAt}>{utcTime(operator.createdAt)}</time></td>
                <td className="px-3 py-3 text-xs text-foreground/60"><time dateTime={operator.updatedAt}>{utcTime(operator.updatedAt)}</time></td>
                <td className="space-x-2 px-3 py-3">
                  {operator.environmentManaged ? (
                    <span className="text-xs text-foreground/60">Managed by environment</span>
                  ) : (
                    <>
                      <button
                        type="button" className={secondaryButtonClass}
                        aria-label={`Reset password for ${operator.login}`}
                        disabled={Boolean(pending[operator.id])}
                        onClick={(event) => startOperation(operator, "reset_password", event.currentTarget)}
                      >
                        {pending[operator.id] === "reset_password" ? "Resetting…" : "Reset password"}
                      </button>
                      {operator.id === currentActorId ? (
                        <span className="text-xs text-foreground/60">Current operator</span>
                      ) : (
                        <button
                          type="button" className={secondaryButtonClass}
                          aria-label={`${operator.status === "ENABLED" ? "Disable" : "Enable"} ${operator.login}`}
                          disabled={Boolean(pending[operator.id])}
                          onClick={(event) => startOperation(operator, operator.status === "ENABLED" ? "disable" : "enable", event.currentTarget)}
                        >
                          {pending[operator.id] ? "Updating…" : operator.status === "ENABLED" ? "Disable" : "Enable"}
                        </button>
                      )}
                      {rowErrors[operator.id] ? <p role="alert" className="mt-2 text-xs text-danger">{rowErrors[operator.id]}</p> : null}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <nav className="flex items-center justify-between text-sm" aria-label="Operator pagination">
        <button type="button" className={secondaryButtonClass} disabled={sortedLocation <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</button>
        <span aria-live="polite">Page {sortedLocation} of {totalPages}</span>
        <button type="button" className={secondaryButtonClass} disabled={sortedLocation >= totalPages} onClick={() => setPage((current) => Math.min(totalPages, current + 1))}>Next</button>
      </nav>

      <dialog
        ref={dialogRef}
        aria-labelledby="operator-dialog-title"
        className="w-[calc(100%-2rem)] max-w-lg rounded-lg border border-border bg-background p-5 text-foreground shadow-lg"
        onCancel={(event) => { event.preventDefault(); closeDialog(); }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            closeDialog();
          }
        }}
      >
        {dialog ? (
          <div className="space-y-4">
            <h2 id="operator-dialog-title" className="font-serif text-lg font-semibold">
              {dialog.kind === "credential"
                ? `Temporary password for ${dialog.login}`
                : dialog.kind === "history"
                  ? `Audit history for ${dialog.operator.login}`
                  : dialog.action === "reset_password"
                    ? `Reset password for ${dialog.operator.login}`
                    : `${dialog.action === "disable" ? "Disable" : "Re-enable"} ${dialog.operator.login}`}
            </h2>
            {dialog.kind === "credential" ? (
              <>
                <p id="operator-dialog-description" className="text-sm text-foreground/70">
                  This credential is shown only now. Refreshing or closing this dialog removes it.
                  {dialog.source === "reset" && dialog.operatorId === currentActorId
                    ? " Your old admin session has been reset; sign in again with this password."
                    : " It is not returned again by operator lists or audit history."}
                </p>
                <div className="space-y-1">
                  <label htmlFor="one-time-password" className="text-sm font-medium">One-time password</label>
                  <input
                    id="one-time-password" data-autofocus type="text" readOnly
                    className={`${inputClass} w-full font-mono`} value={dialog.password}
                    autoComplete="off" onFocus={(event) => event.currentTarget.select()}
                  />
                </div>
                {copyError ? <p role="alert" className="text-sm text-danger">{copyError}</p> : null}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={secondaryButtonClass} onClick={() => void copyOnce()} disabled={dialog.copied || copying}>
                    {dialog.copied ? "Copied" : "Copy password once"}
                  </button>
                  <button type="button" className={primaryButtonClass} onClick={closeDialog}>Close and discard credentials</button>
                </div>
              </>
            ) : dialog.kind === "confirm" ? (
              <>
                <p id="operator-dialog-description" className="text-sm text-foreground/70">
                  {dialog.action === "reset_password"
                    ? "Resetting rotates the password and invalidates active sessions. The new password appears only once."
                    : dialog.action === "disable"
                      ? "This stops administrator login immediately and invalidates active sessions. It preserves the account and audit history."
                      : "Re-enabling allows a new login; old sessions will not resume automatically."}
                </p>
                {dialog.action === "reset_password" && dialog.operator.id === currentActorId ? (
                  <p className="text-sm text-foreground/70">This is your current operator. You must sign in again with the new password.</p>
                ) : null}
                <div className="flex gap-2">
                  <button data-autofocus type="button" className={secondaryButtonClass} onClick={closeDialog}>Cancel</button>
                  <button
                    type="button" className={primaryButtonClass}
                    onClick={() => beginRowOperation(dialog.operator, dialog.action)}
                    disabled={Boolean(pending[dialog.operator.id])}
                  >
                    {dialog.action === "reset_password" ? "Confirm password reset" : dialog.action === "disable" ? "Disable operator" : "Enable operator"}
                  </button>
                </div>
              </>
            ) : (
              <>
                {historyLoading ? <p role="status" className="text-sm text-foreground/60">Loading audit history…</p> : null}
                {historyError ? (
                  <div className="space-y-2">
                    <p role="alert" className="text-sm text-danger">{historyError}</p>
                    <button
                      type="button" className={secondaryButtonClass}
                      onClick={() => {
                        // Keep keyboard focus inside the dialog when the retry button unmounts.
                        dialogRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
                        void loadHistory(dialog.operator);
                      }}
                    >
                      Retry audit
                    </button>
                  </div>
                ) : null}
                {!historyLoading && !historyError && history.length === 0 ? <p className="text-sm text-foreground/70">No lifecycle events recorded.</p> : null}
                {history.length > 0 ? (
                  <ol className="max-h-80 space-y-3 overflow-y-auto">
                    {history.map((event) => (
                      <li key={event.id} className="rounded border border-border p-3 text-sm">
                        <p className="font-mono text-xs">{event.action}</p>
                        <p>{event.outcome}</p>
                        <p className="text-xs text-foreground/70">Actor: <span className="font-mono break-all">{event.actorUserId}</span></p>
                        <time dateTime={event.createdAt} className="text-xs text-foreground/60">{utcTime(event.createdAt)}</time>
                      </li>
                    ))}
                  </ol>
                ) : null}
                <button data-autofocus type="button" className={secondaryButtonClass} onClick={closeDialog}>Close audit history</button>
              </>
            )}
          </div>
        ) : null}
      </dialog>
    </div>
  );
}
