"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * Client form for `/admin/login` (Task 44): posts username/password to
 * `POST /api/admin/login`, which requires both an ADMIN-role Google
 * session and the dedicated admin-UI credentials, then sets the
 * short-lived admin-UI session cookie. On success, routes to `/admin`.
 *
 * 401 (bad credentials / no ADMIN session) and 429 (locked out) are
 * surfaced as distinct inline messages.
 */
export default function AdminLoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      if (response.ok) {
        router.replace("/admin");
        return;
      }

      const data = (await response.json().catch(() => null)) as
        | { error?: string }
        | null;
      if (data?.error === "locked") {
        setError("Too many failed attempts. Try again later.");
      } else if (data?.error === "unauthorized") {
        setError("Sign in with the admin Google account first, then retry.");
      } else if (data?.error === "not_configured") {
        setError(
          "Admin credentials are not configured on the server (check ADMIN_UI_USERNAME and ADMIN_UI_PASSWORD_HASH).",
        );
      } else if (response.status === 401) {
        setError("Invalid username or password.");
      } else if (response.status === 403) {
        setError("Your account does not have admin access.");
      } else {
        setError("Admin sign-in is not available right now.");
      }
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <p className="text-sm text-foreground/70">
        Provisioned operators can sign in with their username and password, without Google.
        Legacy Google administrators can continue with the shared admin credentials.
      </p>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-foreground/70">Username</span>
        <input
          type="text"
          name="username"
          autoComplete="username"
          required
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          className="rounded-md border border-border bg-surface-muted px-3 py-2 text-sm"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-foreground/70">Password</span>
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="rounded-md border border-border bg-surface-muted px-3 py-2 text-sm"
        />
      </label>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={submitting}
        className="rounded-full bg-foreground px-6 py-2 text-sm font-medium text-background transition-colors hover:opacity-80 disabled:opacity-50"
      >
        {submitting ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
