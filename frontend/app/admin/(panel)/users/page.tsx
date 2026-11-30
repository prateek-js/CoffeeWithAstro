"use client";

import { useEffect, useState } from "react";

import {
  AdminPageHeader,
  AdminSection,
  AdminTable,
  EmptyState,
  Notice,
  PageLoading,
  type AdminColumn,
} from "@/components/admin/ui";
import type { AdminUserSummary } from "@/types/admin";

interface LegendPage {
  key: string;
  href: string;
  label: string;
  description: string;
  defaultAudience: "astrologer" | "general" | "both";
  audience: "astrologer" | "general" | "both";
  overridden: boolean;
}

/**
 * Admin user-management view (Task 24; profile switcher added TASK-055).
 *
 * Fetches `GET /api/admin/users` (Prisma-backed list of every user, their
 * role, experience profile, and current subscription tier) and renders a
 * table with per-row tier and profile `<select>`s. Changing either
 * immediately PATCHes the matching route (`/[id]/subscription`,
 * `/[id]/profile`) and, on success, updates that row's local state —
 * mirroring the optimistic-on-success (not optimistic-before) update
 * style used by `app/admin/categories/page.tsx`'s inline actions.
 *
 * The profile switch is live, not a sign-in-time default: the dashboard
 * pages resolve `User.profileType` from the database on every render
 * (lib/profile-guard.ts), so a flip reaches the user's open tab on its
 * next navigation. New sign-ups already default to GENERAL (auth.ts's
 * createUser hook); this switcher is how an account becomes ASTROLOGER.
 *
 * Below the table, the profile-pages legend (from
 * lib/user-profile.ts's PROFILE_PAGES registry) shows which pages serve
 * which profile, so the admin can see what a flip actually changes.
 *
 * No user-list refetch after a PATCH: the subscription response body
 * doesn't echo `user_id` (see `SubscriptionResponse`), so the row being
 * edited is tracked by its own id from the click handler's closure
 * instead. The profile route does echo the user — both handlers still
 * patch by closure id, keeping one pattern.
 *
 * Styled from the shared admin kit (Task 8 of the admin portal UI
 * cleanup) — `AdminPageHeader`, `AdminTable`, `AdminSection` (the
 * legend), `PageLoading` and `Notice` — with no per-page style
 * constants. Per-page choices:
 *   - The table keeps its original Email / Role / Profile / Tier columns
 *     verbatim: the brief's "name" and "joined" columns would need data
 *     `GET /api/admin/users` doesn't return (`AdminUserSummary` has no
 *     display name or created-at), and this task is markup-only.
 *   - The per-row profile and tier `<select>`s are state-changing
 *     controls (ruling R7): element kind, handlers, `aria-label`s and
 *     test ids stay exactly; only their className moves to the same
 *     token classes the other converted pages' selects use (sized
 *     `px-2 py-1` here to keep the table rows dense).
 *   - The legend stays its own `AdminSection` with its heading text
 *     verbatim; the test ids (`profile-pages-legend`,
 *     `legend-select-*`, `legend-reset-*`) live on the `<ul>`/controls
 *     inside it, which are unchanged.
 *   - The page-level "Loading..." is not pinned by any test, so it
 *     becomes `PageLoading`; the legend's inline "Loading page
 *     profiles..." stays a plain token-styled `<p>` (a second skeleton
 *     inside the section would outweigh its three-row list). The
 *     "No users yet." empty state becomes `EmptyState` (the wording is
 *     not pinned to any element kind, and the table is already gone at
 *     that point).
 */
export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [legendPages, setLegendPages] = useState<LegendPage[]>([]);
  const [legendLoading, setLegendLoading] = useState(true);
  const [legendError, setLegendError] = useState<string | null>(null);
  const [savingLegendKey, setSavingLegendKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/admin/users");

        if (!response.ok) {
          if (!cancelled) setError("Failed to load users.");
          return;
        }

        const data = (await response.json()) as AdminUserSummary[];
        if (!cancelled) setUsers(data);
      } catch {
        if (!cancelled) setError("Failed to load users.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  // The editable page-profile legend: registry defaults + admin overrides,
  // from the same API the legend PATCHes/DELETEs against.
  useEffect(() => {
    let cancelled = false;

    async function loadLegend() {
      try {
        const response = await fetch("/api/admin/profile-pages");
        if (!response.ok) {
          if (!cancelled) setLegendError("Failed to load page profiles.");
          return;
        }
        const data = (await response.json()) as { pages: LegendPage[] };
        if (!cancelled) setLegendPages(data.pages);
      } catch {
        if (!cancelled) setLegendError("Failed to load page profiles.");
      } finally {
        if (!cancelled) setLegendLoading(false);
      }
    }

    loadLegend();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLegendChange(
    key: string,
    audience: "astrologer" | "general" | "both",
  ) {
    setSavingLegendKey(key);
    setLegendError(null);

    try {
      const response = await fetch("/api/admin/profile-pages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, audience }),
      });

      if (!response.ok) {
        setLegendError("Failed to update the page profile.");
        return;
      }

      setLegendPages((current) =>
        current.map((page) =>
          page.key === key
            ? { ...page, audience, overridden: audience !== page.defaultAudience }
            : page,
        ),
      );
    } catch {
      setLegendError("Failed to update the page profile.");
    } finally {
      setSavingLegendKey(null);
    }
  }

  async function handleLegendReset(key: string) {
    setSavingLegendKey(key);
    setLegendError(null);

    try {
      const response = await fetch(`/api/admin/profile-pages?key=${encodeURIComponent(key)}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        setLegendError("Failed to reset the page profile.");
        return;
      }

      setLegendPages((current) =>
        current.map((page) =>
          page.key === key
            ? { ...page, audience: page.defaultAudience, overridden: false }
            : page,
        ),
      );
    } catch {
      setLegendError("Failed to reset the page profile.");
    } finally {
      setSavingLegendKey(null);
    }
  }

  async function handleTierChange(userId: string, tier: "FREE" | "PREMIUM") {
    setSavingUserId(userId);
    setRowError(null);

    try {
      const response = await fetch(`/api/admin/users/${userId}/subscription`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tier }),
      });

      if (!response.ok) {
        setRowError("Failed to update subscription tier.");
        return;
      }

      setUsers((current) =>
        current.map((user) => (user.id === userId ? { ...user, tier } : user)),
      );
    } catch {
      setRowError("Failed to update subscription tier.");
    } finally {
      setSavingUserId(null);
    }
  }

  async function handleProfileChange(
    userId: string,
    profile: "ASTROLOGER" | "GENERAL",
  ) {
    setSavingUserId(userId);
    setRowError(null);

    try {
      const response = await fetch(`/api/admin/users/${userId}/profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile }),
      });

      if (!response.ok) {
        setRowError("Failed to update experience profile.");
        return;
      }

      setUsers((current) =>
        current.map((user) => (user.id === userId ? { ...user, profileType: profile } : user)),
      );
    } catch {
      setRowError("Failed to update experience profile.");
    } finally {
      setSavingUserId(null);
    }
  }

  // Defined inside the component: the profile/tier cells close over the
  // per-row handlers and the saving state, exactly as the hand-rolled
  // `<table>` did.
  const columns: AdminColumn<AdminUserSummary>[] = [
    { key: "email", header: "Email", render: (user) => user.email },
    { key: "role", header: "Role", render: (user) => user.role },
    {
      key: "profile",
      header: "Profile",
      render: (user) => (
        <select
          aria-label={`Experience profile for ${user.email}`}
          value={user.profileType}
          disabled={savingUserId === user.id}
          onChange={(event) =>
            handleProfileChange(
              user.id,
              event.target.value as "ASTROLOGER" | "GENERAL",
            )
          }
          className="lofi-target rounded-md border border-border bg-surface px-2 py-1 text-foreground outline-none transition-colors focus:border-primary"
          data-testid={`profile-select-${user.email}`}
        >
          <option value="ASTROLOGER">ASTROLOGER</option>
          <option value="GENERAL">GENERAL</option>
        </select>
      ),
    },
    {
      key: "tier",
      header: "Tier",
      render: (user) => (
        <select
          aria-label={`Subscription tier for ${user.email}`}
          value={user.tier}
          disabled={savingUserId === user.id}
          onChange={(event) =>
            handleTierChange(user.id, event.target.value as "FREE" | "PREMIUM")
          }
          className="lofi-target rounded-md border border-border bg-surface px-2 py-1 text-foreground outline-none transition-colors focus:border-primary"
        >
          <option value="FREE">FREE</option>
          <option value="PREMIUM">PREMIUM</option>
        </select>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Users"
        description="Every registered user, their role, experience profile, and current subscription tier. Change a tier or profile with the dropdowns."
      />

      {isLoading && <PageLoading />}
      {error && <Notice tone="danger">{error}</Notice>}
      {rowError && <Notice tone="danger">{rowError}</Notice>}

      {!isLoading && !error && users.length === 0 && (
        <EmptyState title="No users yet." />
      )}

      {!isLoading && !error && users.length > 0 && (
        <AdminTable
          columns={columns}
          rows={users}
          rowKey={(user) => user.id}
          data-testid="admin-users-table"
        />
      )}

      {/* Live, EDITABLE legend of the profile framework (TASK-055 + follow-up):
          which page serves which experience. Loaded from
          /api/admin/profile-pages (registry defaults + admin overrides);
          changing a row PATCHes the override and DELETE resets to the
          default — the dashboard gate re-reads per render, so changes apply
          on the user's next navigation. */}
      <AdminSection title="Page profiles (live)">
        <div className="flex flex-col gap-2">
          <p className="text-xs text-foreground/70">
            New sign-ups join with the <strong>GENERAL</strong> profile (plain-language
            astrology). Switch a user to <strong>ASTROLOGER</strong> to give them the full
            practitioner dashboard. Below, choose which experience each page or
            chart tool serves — <strong>astrologer</strong> (practitioner-only),{" "}
            <strong>general</strong> (plain-language-only) or <strong>both</strong>.
            Changes apply on users&rsquo; next navigation; &ldquo;Reset&rdquo; restores the
            built-in default.
          </p>
          {legendError && <Notice tone="danger">{legendError}</Notice>}
          {legendLoading && <p className="text-xs text-foreground/60">Loading page profiles...</p>}
          {/* The list stays mounted on a failed save: the error banner shows
              above while the rows keep their last-known-good values, mirroring
              the user table's optimistic-on-success pattern. */}
          {!legendLoading && (
            <ul className="mt-1 flex flex-col gap-1.5" data-testid="profile-pages-legend">
              {legendPages.map((page) => (
                <li key={page.key} className="flex flex-wrap items-baseline gap-x-2 text-xs">
                  <span className="font-mono text-foreground/80">{page.href}</span>
                  <select
                    aria-label={`Audience for ${page.href}`}
                    value={page.audience}
                    disabled={savingLegendKey === page.key}
                    onChange={(event) =>
                      handleLegendChange(
                        page.key,
                        event.target.value as "astrologer" | "general" | "both",
                      )
                    }
                    className="lofi-target rounded-md border border-border bg-surface px-2 py-1 text-xs text-foreground outline-none transition-colors focus:border-primary"
                    data-testid={`legend-select-${page.key}`}
                  >
                    <option value="astrologer">astrologer</option>
                    <option value="general">general</option>
                    <option value="both">both</option>
                  </select>
                  {page.overridden && (
                    <button
                      type="button"
                      onClick={() => handleLegendReset(page.key)}
                      disabled={savingLegendKey === page.key}
                      className="text-[10px] text-foreground/60 underline underline-offset-2 hover:text-foreground"
                      data-testid={`legend-reset-${page.key}`}
                    >
                      Reset
                    </button>
                  )}
                  <span className="text-foreground/70">
                    <strong className="font-semibold text-foreground/90">{page.label}</strong>
                    {" — "}
                    {page.description}
                    {page.overridden && (
                      <em className="ml-1 text-[10px] not-italic text-accent">
                        (overridden — default: {page.defaultAudience})
                      </em>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </AdminSection>
    </div>
  );
}
