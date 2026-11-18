"use client";

import { useEffect, useState } from "react";

import type { AdminUserSummary } from "@/types/admin";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { PROFILE_PAGES } from "@/lib/user-profile";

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
 */
export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);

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

  return (
    <div className="flex flex-col gap-6">
      <SectionHeading
        title="Users"
        subtitle="Every registered user, their role, experience profile, and current subscription tier. Change a tier or profile with the dropdowns."
      />

      {isLoading && <p className="text-sm text-foreground/60">Loading...</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {rowError && <p className="text-sm text-red-600">{rowError}</p>}

      {!isLoading && !error && users.length === 0 && (
        <p className="text-sm text-foreground/60">No users yet.</p>
      )}

      {!isLoading && !error && users.length > 0 && (
        <table className="w-full text-left text-sm" data-testid="admin-users-table">
          <thead>
            <tr className="border-b border-black/10 dark:border-white/15">
              <th className="py-2 pr-4">Email</th>
              <th className="py-2 pr-4">Role</th>
              <th className="py-2 pr-4">Profile</th>
              <th className="py-2 pr-4">Tier</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id} className="border-b border-black/5 dark:border-white/10">
                <td className="py-2 pr-4">{user.email}</td>
                <td className="py-2 pr-4">{user.role}</td>
                <td className="py-2 pr-4">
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
                    className="rounded border border-black/10 bg-background px-2 py-1 dark:border-white/15"
                    data-testid={`profile-select-${user.email}`}
                  >
                    <option value="ASTROLOGER">ASTROLOGER</option>
                    <option value="GENERAL">GENERAL</option>
                  </select>
                </td>
                <td className="py-2 pr-4">
                  <select
                    aria-label={`Subscription tier for ${user.email}`}
                    value={user.tier}
                    disabled={savingUserId === user.id}
                    onChange={(event) =>
                      handleTierChange(user.id, event.target.value as "FREE" | "PREMIUM")
                    }
                    className="rounded border border-black/10 bg-background px-2 py-1 dark:border-white/15"
                  >
                    <option value="FREE">FREE</option>
                    <option value="PREMIUM">PREMIUM</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* Live legend of the profile framework (TASK-055): which page serves
          which experience. Sourced from lib/user-profile.ts's registry, the
          same list the dashboard gate enforces. */}
      <div className="flex flex-col gap-2 rounded-xl border border-border/70 bg-surface/60 p-4">
        <h3 className="text-xs font-bold uppercase tracking-widest text-foreground/60">
          Experience profiles (live)
        </h3>
        <p className="text-xs text-foreground/70">
          New sign-ups join with the <strong>GENERAL</strong> profile (plain-language
          astrology). Switch a user to <strong>ASTROLOGER</strong> to give them the full
          practitioner dashboard. The change applies on the user&rsquo;s next page
          navigation — no sign-out needed.
        </p>
        <ul className="mt-1 flex flex-col gap-1.5" data-testid="profile-pages-legend">
          {PROFILE_PAGES.map((page) => (
            <li key={page.href} className="flex flex-wrap items-baseline gap-x-2 text-xs">
              <span className="font-mono text-foreground/80">{page.href}</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                  page.audience === "astrologer"
                    ? "border border-primary/30 bg-primary/10 text-primary"
                    : page.audience === "general"
                      ? "border border-accent/30 bg-accent/10 text-accent"
                      : "border border-border bg-surface-muted text-foreground/70"
                }`}
              >
                {page.audience}
              </span>
              <span className="text-foreground/70">
                <strong className="font-semibold text-foreground/90">{page.label}</strong>
                {" — "}
                {page.description}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
