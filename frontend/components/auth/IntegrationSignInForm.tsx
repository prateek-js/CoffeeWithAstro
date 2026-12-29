"use client";

import { useState, type FormEvent } from "react";
import { integrationSignInAction } from "@/app/(auth)/signin/actions";

export function IntegrationSignInForm({ callbackUrl }: { callbackUrl: string }) {
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const formData = new FormData(event.currentTarget);
    const action = integrationSignInAction.bind(null, callbackUrl);
    setError(false);
    setPending(true);
    try {
      await action(formData);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="w-full border-t border-border/40 pt-6">
      <div className="mb-4 flex flex-col gap-1">
        <h3 className="text-sm font-semibold text-foreground">Integration accounts</h3>
        <p className="text-xs text-foreground/60">
          For admin-provisioned partner access only.
        </p>
      </div>
      <form
        onSubmit={handleSubmit}
        onChange={() => setError(false)}
        className="flex w-full flex-col gap-3 text-left"
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="integration-login" className="text-xs font-medium text-foreground/80">
            Integration username
          </label>
          <input
            id="integration-login"
            name="login"
            type="text"
            autoComplete="username"
            required
            disabled={pending}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-primary"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="integration-password" className="text-xs font-medium text-foreground/80">
            Integration password
          </label>
          <input
            id="integration-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            disabled={pending}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-primary"
          />
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            Invalid integration credentials.
          </p>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending}
          className="mt-1 w-full rounded-lg border border-primary/40 bg-primary/10 px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-primary/20 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "Signing in…" : "Sign in as integration"}
        </button>
      </form>
    </div>
  );
}
