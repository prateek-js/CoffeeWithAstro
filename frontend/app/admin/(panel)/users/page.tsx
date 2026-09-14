"use client";

import { useEffect, useState } from "react";

import type { AdminUserSummary } from "@/types/admin";
import { SectionHeading } from "@/components/ui/SectionHeading";

/**
 * Admin user-management view (Task 24).
 *
 * Fetches `GET /api/admin/users` (Prisma-backed list of every user, their
 * role, and current subscription tier) and renders a table with a
 * per-row tier `<select>`. Changing a row's tier immediately PATCHes
 * `/api/admin/users/[id]/subscription` and, on success, updates that row's
 * local state — mirroring the optimistic-on-success (not optimistic-before)
 * update style used by `app/admin/categories/page.tsx`'s inline actions.
 *
 * No user-list refetch after a PATCH: the backend response body doesn't
 * echo `user_id`, only `tier`/`token_balance`/`free_questions_used` (see
 * `SubscriptionResponse`), so the row being edited is tracked by its own
 * id from the click handler's closure instead.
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

  return (
    <div className="flex flex-col gap-6">
      <SectionHeading
        title="Users"
        subtitle="Every registered user, their role, and their current subscription tier. Change a tier with the dropdown in the last column."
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
    </div>
  );
}
