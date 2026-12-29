"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";

import { SectionHeading } from "@/components/ui/SectionHeading";
import type {
  AdminIntegrationGrant,
  AdminIntegrationSummary,
} from "@/types/admin";

const inputClass =
  "rounded border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const secondaryButtonClass =
  "rounded border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50";
const primaryButtonClass =
  "rounded bg-foreground px-4 py-2 text-sm font-medium text-background hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50";

type CredentialDisclosure = {
  login: string;
  password: string;
  copied: boolean;
};

type ProvisionResponse = {
  id: string;
  login: string;
  temporaryPassword: string;
  tier: "PREMIUM";
};

function grantRevocationTime(grant: AdminIntegrationGrant) {
  return grant.revokedAt ? new Date(grant.revokedAt).toLocaleString() : null;
}

export function IntegrationManager() {
  const [integrations, setIntegrations] = useState<AdminIntegrationSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [login, setLogin] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [formErrorField, setFormErrorField] = useState<"login" | "displayName" | null>(null);
  const [isProvisioning, setIsProvisioning] = useState(false);
  const [credential, setCredential] = useState<CredentialDisclosure | null>(null);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminIntegrationSummary | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const confirmationRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const loginInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const provisionTriggerRef = useRef<HTMLButtonElement>(null);
  const deleteTriggerRef = useRef<HTMLButtonElement>(null);
  const copyInFlightRef = useRef(false);
  const restoreProvisionFocusRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/admin/integrations");
        if (!response.ok) throw new Error("load_failed");
        const data = (await response.json()) as {
          integrations: AdminIntegrationSummary[];
        };
        if (!cancelled) setIntegrations(data.integrations);
      } catch {
        if (!cancelled) setLoadError("Failed to load integrations. Try again.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (credential) passwordRef.current?.focus();
  }, [credential]);

  useEffect(() => {
    if (showForm) {
      loginInputRef.current?.focus();
    } else if (restoreProvisionFocusRef.current) {
      restoreProvisionFocusRef.current = false;
      provisionTriggerRef.current?.focus();
    }
  }, [showForm]);

  useEffect(() => {
    if (deleteTarget) confirmationRef.current?.focus();
  }, [deleteTarget]);

  function openProvisionForm() {
    restoreProvisionFocusRef.current = false;
    clearFormError();
    setShowForm(true);
  }

  function cancelProvisionForm() {
    restoreProvisionFocusRef.current = true;
    setShowForm(false);
    clearFormError();
  }

  function clearFormError(field?: "login" | "displayName") {
    if (!field || formErrorField === field) {
      setFormError(null);
      setFormErrorField(null);
    }
  }

  function validateField(field: "login" | "displayName") {
    const value = field === "login" ? login : displayName;
    if (value.trim()) return;
    setFormErrorField(field);
    setFormError(field === "login" ? "Enter an integration login." : "Enter a display name.");
  }

  async function provision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isProvisioning) return;
    if (!login.trim() || !displayName.trim()) {
      const field = !login.trim() ? "login" : "displayName";
      setFormErrorField(field);
      setFormError(field === "login" ? "Enter an integration login." : "Enter a display name.");
      document.getElementById(field === "login" ? "integration-login" : "integration-display-name")?.focus();
      return;
    }

    setIsProvisioning(true);
    clearFormError();
    setActionError(null);
    try {
      const response = await fetch("/api/admin/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login: login.trim(), displayName: displayName.trim() }),
      });
      if (!response.ok) {
        setFormError(
          response.status === 409
            ? "That integration login is already in use."
            : "Failed to provision the integration. Try again.",
        );
        setFormErrorField(null);
        return;
      }
      const created = (await response.json()) as ProvisionResponse;
      const summary: AdminIntegrationSummary = {
        id: created.id,
        login: created.login,
        status: "ENABLED",
        tier: created.tier,
        createdAt: new Date().toISOString(),
        grants: [],
      };
      setIntegrations((current) => [summary, ...current]);
      setCredential({
        login: created.login,
        password: created.temporaryPassword,
        copied: false,
      });
      setLogin("");
      setDisplayName("");
      setShowForm(false);
    } catch {
      setFormError("Failed to provision the integration. Try again.");
      setFormErrorField(null);
    } finally {
      setIsProvisioning(false);
    }
  }

  async function resetPassword(integration: AdminIntegrationSummary) {
    if (pendingAction) return;
    setPendingAction(`reset:${integration.id}`);
    setActionError(null);
    try {
      const response = await fetch(`/api/admin/integrations/${integration.id}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_password" }),
      });
      if (!response.ok) throw new Error("action_failed");
      const result = (await response.json()) as { temporaryPassword: string };
      setCredential({
        login: integration.login,
        password: result.temporaryPassword,
        copied: false,
      });
    } catch {
      setActionError("Failed to reset the password. Try again.");
    } finally {
      setPendingAction(null);
    }
  }

  async function copyPasswordOnce() {
    if (!credential || credential.copied || copyInFlightRef.current) return;
    const disclosure = credential;
    copyInFlightRef.current = true;
    try {
      await navigator.clipboard.writeText(disclosure.password);
      setCredential((current) =>
        current === disclosure ? { ...disclosure, copied: true } : current,
      );
    } catch {
      setActionError("Could not copy the password. Select it and copy it manually.");
    } finally {
      copyInFlightRef.current = false;
    }
  }

  async function setDisabled(integration: AdminIntegrationSummary, disabled: boolean) {
    if (pendingAction) return;
    setPendingAction(`status:${integration.id}`);
    setActionError(null);
    try {
      const response = await fetch(`/api/admin/integrations/${integration.id}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_disabled", disabled }),
      });
      if (!response.ok) throw new Error("action_failed");
      const revokedAt = disabled ? new Date().toISOString() : null;
      setIntegrations((current) =>
        current.map((row) =>
          row.id === integration.id
            ? {
                ...row,
                status: disabled ? "DISABLED" : "ENABLED",
                grants: revokedAt
                  ? row.grants.map((grant) =>
                      grant.revokedAt ? grant : { ...grant, revokedAt },
                    )
                  : row.grants,
              }
            : row,
        ),
      );
    } catch {
      setActionError("Failed to update the integration status. Try again.");
    } finally {
      setPendingAction(null);
    }
  }

  async function revokeGrant(integration: AdminIntegrationSummary, grantId: string) {
    if (pendingAction) return;
    setPendingAction(`grant:${grantId}`);
    setActionError(null);
    try {
      const response = await fetch(`/api/admin/integrations/${integration.id}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "revoke_grant", grantId }),
      });
      if (!response.ok) throw new Error("action_failed");
      const revokedAt = new Date().toISOString();
      setIntegrations((current) =>
        current.map((row) =>
          row.id === integration.id
            ? {
                ...row,
                grants: row.grants.map((grant) =>
                  grant.id === grantId ? { ...grant, revokedAt } : grant,
                ),
              }
            : row,
        ),
      );
    } catch {
      setActionError("Failed to revoke the grant. Try again.");
    } finally {
      setPendingAction(null);
    }
  }

  function openDeleteDialog(
    integration: AdminIntegrationSummary,
    trigger: HTMLButtonElement,
  ) {
    deleteTriggerRef.current = trigger;
    setDeleteTarget(integration);
    setConfirmation("");
    setDeleteError(null);
  }

  function closeDeleteDialog() {
    if (isDeleting) return;
    setDeleteTarget(null);
    setConfirmation("");
    setDeleteError(null);
    deleteTriggerRef.current?.focus();
  }

  function handleDialogKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeDeleteDialog();
      return;
    }
    if (event.key !== "Tab") return;
    const controls = dialogRef.current?.querySelectorAll<HTMLElement>(
      "button:not([disabled]), input:not([disabled])",
    );
    if (!controls?.length) return;
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  async function deleteIntegration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!deleteTarget || isDeleting) return;
    if (confirmation !== deleteTarget.login) {
      setDeleteError(`Type ${deleteTarget.login} exactly to confirm deletion.`);
      confirmationRef.current?.focus();
      return;
    }

    setIsDeleting(true);
    setDeleteError(null);
    try {
      const response = await fetch(`/api/admin/integrations/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("delete_failed");
      setIntegrations((current) => current.filter((row) => row.id !== deleteTarget.id));
      setCredential((current) => (current?.login === deleteTarget.login ? null : current));
      setDeleteTarget(null);
      setConfirmation("");
      searchInputRef.current?.focus();
    } catch {
      setDeleteError("Failed to delete the integration. Try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  const query = search.trim().toLowerCase();
  const visibleIntegrations = integrations.filter((integration) =>
    integration.login.toLowerCase().includes(query),
  );

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <SectionHeading
        title="Integrations"
        subtitle="Provision partner credentials, manage access, and revoke grants."
        action={
          !showForm ? (
            <button
              ref={provisionTriggerRef}
              type="button"
              className={primaryButtonClass}
              onClick={openProvisionForm}
            >
              Provision integration
            </button>
          ) : undefined
        }
      />

      {showForm && (
        <form
          className="flex max-w-xl flex-col gap-4 rounded-xl border border-border bg-surface p-4"
          onSubmit={provision}
          noValidate
        >
          <h2 className="text-base font-semibold">Provision a partner integration</h2>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium" htmlFor="integration-login">
              Integration login
            </label>
            <input
              ref={loginInputRef}
              id="integration-login"
              className={inputClass}
              value={login}
              onChange={(event) => {
                setLogin(event.target.value);
                clearFormError("login");
              }}
              onFocus={() => clearFormError("login")}
              onBlur={() => validateField("login")}
              aria-invalid={formErrorField === "login" && Boolean(formError)}
              aria-describedby={formErrorField === "login" ? "provision-error" : undefined}
              autoComplete="off"
              required
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium" htmlFor="integration-display-name">
              Display name
            </label>
            <input
              id="integration-display-name"
              className={inputClass}
              value={displayName}
              onChange={(event) => {
                setDisplayName(event.target.value);
                clearFormError("displayName");
              }}
              onFocus={() => clearFormError("displayName")}
              onBlur={() => validateField("displayName")}
              aria-invalid={formErrorField === "displayName" && Boolean(formError)}
              aria-describedby={formErrorField === "displayName" ? "provision-error" : undefined}
              autoComplete="organization"
              required
            />
          </div>
          {formError && (
            <p id="provision-error" role="alert" className="text-sm text-danger">
              {formError}
            </p>
          )}
          <div className="flex gap-3">
            <button
              type="submit"
              className={primaryButtonClass}
              aria-busy={isProvisioning}
            >
              {isProvisioning ? "Provisioning..." : "Create integration"}
            </button>
            <button
              type="button"
              className={secondaryButtonClass}
              onClick={cancelProvisionForm}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {credential && (
        <section
          aria-label={`One-time password for ${credential.login}`}
          className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4"
        >
          <h2 className="text-base font-semibold">Save this temporary password now</h2>
          <p className="text-sm text-foreground/70">
            It is not included in later integration lists and cannot be shown again.
          </p>
          <label className="flex flex-col gap-1 text-sm font-medium" htmlFor="temporary-password">
            Temporary password for {credential.login}
          </label>
          <input
            ref={passwordRef}
            id="temporary-password"
            className={`${inputClass} max-w-xl font-mono`}
            value={credential.password}
            readOnly
            autoComplete="off"
            spellCheck={false}
            onFocus={(event) => event.currentTarget.select()}
          />
          <div className="flex flex-wrap items-center gap-3">
            {!credential.copied && (
              <button type="button" className={secondaryButtonClass} onClick={copyPasswordOnce}>
                Copy password once
              </button>
            )}
            {credential.copied && <span className="text-sm text-success">Password copied once.</span>}
            <button type="button" className={secondaryButtonClass} onClick={() => setCredential(null)}>
              Dismiss password
            </button>
          </div>
        </section>
      )}

      {actionError && <p role="alert" className="text-sm text-danger">{actionError}</p>}

      <section className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4" aria-label="Integration accounts">
        <div className="w-full max-w-md">
          <label className="mb-1 block text-sm font-medium" htmlFor="integration-search">
            Search integrations
          </label>
          <input
            ref={searchInputRef}
            id="integration-search"
            type="search"
            className={`${inputClass} w-full`}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by login"
          />
        </div>

        {isLoading && <p className="text-sm text-foreground/60">Loading integrations...</p>}
        {loadError && <p role="alert" className="text-sm text-danger">{loadError}</p>}
        {!isLoading && !loadError && integrations.length === 0 && (
          <p className="text-sm text-foreground/60">No integrations yet.</p>
        )}
        {!isLoading && !loadError && integrations.length > 0 && visibleIntegrations.length === 0 && (
          <p className="text-sm text-foreground/60">No integrations match this search.</p>
        )}

        {!isLoading && !loadError && visibleIntegrations.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <caption className="sr-only">Provisioned integrations and grants</caption>
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-foreground/60">
                  <th className="px-3 py-2 font-medium" scope="col">Login</th>
                  <th className="px-3 py-2 font-medium" scope="col">Status / tier</th>
                  <th className="px-3 py-2 font-medium" scope="col">Grants</th>
                  <th className="px-3 py-2 font-medium" scope="col">Account actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleIntegrations.map((integration) => (
                  <tr key={integration.id} className="border-b border-border align-top last:border-b-0">
                    <td className="px-3 py-4">
                      <code className="font-medium text-foreground">{integration.login}</code>
                      <div className="mt-1 text-xs text-foreground/60">{integration.id}</div>
                    </td>
                    <td className="px-3 py-4">
                      <div>{integration.status}</div>
                      <div className="mt-1 text-xs text-foreground/60">{integration.tier}</div>
                    </td>
                    <td className="px-3 py-4">
                      {integration.grants.length === 0 ? (
                        <span className="text-foreground/60">No grants</span>
                      ) : (
                        <ul className="flex flex-col gap-3">
                          {integration.grants.map((grant) => (
                            <li key={grant.id}>
                              <code>{grant.id}</code>
                              <div className="mt-1 text-xs text-foreground/60">
                                {grant.clientId} · {grant.scopes.join(", ")}
                              </div>
                              {grant.revokedAt ? (
                                <div className="mt-1 flex gap-1 text-xs text-foreground/60">
                                  <span>Revoked</span>
                                  <span aria-hidden="true">·</span>
                                  <time>{grantRevocationTime(grant)}</time>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  className={`${secondaryButtonClass} mt-2`}
                                  aria-label={`Revoke grant ${grant.id}`}
                                  disabled={pendingAction !== null}
                                  onClick={() => revokeGrant(integration, grant.id)}
                                >
                                  {pendingAction === `grant:${grant.id}` ? "Revoking..." : "Revoke grant"}
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="px-3 py-4">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className={secondaryButtonClass}
                          aria-label={`Reset password for ${integration.login}`}
                          disabled={pendingAction !== null}
                          onClick={() => resetPassword(integration)}
                        >
                          {pendingAction === `reset:${integration.id}` ? "Resetting..." : "Reset password"}
                        </button>
                        <button
                          type="button"
                          className={secondaryButtonClass}
                          aria-label={`${integration.status === "ENABLED" ? "Disable" : "Enable"} integration for ${integration.login}`}
                          disabled={pendingAction !== null}
                          onClick={() => setDisabled(integration, integration.status === "ENABLED")}
                        >
                          {integration.status === "ENABLED" ? "Disable integration" : "Enable integration"}
                        </button>
                        <button
                          type="button"
                          className="rounded border border-danger px-3 py-2 text-sm font-medium text-danger hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
                          aria-label={`Delete integration ${integration.login}`}
                          disabled={pendingAction !== null}
                          onClick={(event) => openDeleteDialog(integration, event.currentTarget)}
                        >
                          Delete integration
                        </button>
                      </div>
                      {pendingAction?.endsWith(`:${integration.id}`) && (
                        <p className="mt-2 text-xs text-foreground/60">Updating...</p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 p-4">
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-integration-title"
            className="w-full max-w-md rounded-xl border border-border bg-surface p-6 shadow-xl"
            onKeyDown={handleDialogKeyDown}
          >
            <h2 id="delete-integration-title" className="text-lg font-semibold">
              Delete {deleteTarget.login}?
            </h2>
            <p className="mt-2 text-sm text-foreground/70">
              This permanently deletes the integration account and its access. This action cannot be undone.
            </p>
            <form className="mt-4 flex flex-col gap-4" onSubmit={deleteIntegration} noValidate>
              <label className="flex flex-col gap-1 text-sm font-medium" htmlFor="delete-confirmation">
                Type {deleteTarget.login} to confirm deletion
                <input
                  ref={confirmationRef}
                  id="delete-confirmation"
                  className={inputClass}
                  value={confirmation}
                  onChange={(event) => {
                    setConfirmation(event.target.value);
                    setDeleteError(null);
                  }}
                  autoComplete="off"
                  required
                />
              </label>
              {deleteError && <p role="alert" className="text-sm text-danger">{deleteError}</p>}
              <div className="flex justify-end gap-3">
                <button type="button" className={secondaryButtonClass} onClick={closeDeleteDialog}>
                  Keep integration
                </button>
                <button
                  type="submit"
                  className="rounded bg-danger px-4 py-2 text-sm font-medium text-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  aria-busy={isDeleting}
                >
                  {isDeleting ? "Deleting..." : "Delete account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
