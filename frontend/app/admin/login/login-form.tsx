"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { FormField, Notice } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

/**
 * Client form for `/admin/login` (Task 44): posts username/password to
 * `POST /api/admin/login`, which requires both an ADMIN-role Google
 * session and the dedicated admin-UI credentials, then sets the
 * short-lived admin-UI session cookie. On success, routes to `/admin`.
 *
 * 401 (bad credentials / no ADMIN session) and 429 (locked out) are
 * surfaced as distinct inline messages.
 *
 * Styled from the shared admin kit (Task 9 of the admin portal UI
 * cleanup) — `FormField` + `Input`, `Button` and `Notice` (the kit is
 * safe to import here: it is presentation-only and pulls nothing from the
 * guarded layout) — with no per-component style constants. The error
 * mapping, request body and post-login redirect are unchanged.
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
      <FormField label="Username" htmlFor="admin-login-username">
        <Input
          id="admin-login-username"
          type="text"
          name="username"
          autoComplete="username"
          required
          value={username}
          onChange={(event) => setUsername(event.target.value)}
        />
      </FormField>
      <FormField label="Password" htmlFor="admin-login-password">
        <Input
          id="admin-login-password"
          type="password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </FormField>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button type="submit" disabled={submitting}>
        {submitting ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
