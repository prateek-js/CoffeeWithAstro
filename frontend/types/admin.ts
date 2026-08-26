/**
 * Types for the admin control panel (Task 17).
 */
import type { Sentiment } from "@/types/rule-builder";

/**
 * Narrow, display-only shape for a rule on the admin all-rules page, as
 * returned by `GET /api/admin/rules`. Deliberately does NOT include
 * `condition_tree` — this route strips it server-side before responding
 * (see that route's docstring), following the same discipline
 * `RuleCardData` (Task 16) and `MatchedRule` already established: nothing
 * in this admin page's rendering path ever needs to decode/preview a
 * condition tree, so it never travels further than the FastAPI response.
 */
export interface AdminRuleSummary {
  id: string;
  name: string;
  category_id: string | null;
  sentiment: Sentiment;
  strength: number;
  is_admin_rule: boolean;
  user_id: string;
  /**
   * The rule owner's email, resolved via Prisma (FastAPI's `RuleResponse`
   * only has `user_id`; see `app/api/admin/rules/route.ts`'s docstring).
   * Nullable only for the edge case where the owning user no longer exists
   * by the time this lookup runs.
   */
  user_email: string | null;
}

/**
 * Row shape for the admin user-management table (Task 24), as returned by
 * `GET /api/admin/users`. `tier` is read directly from Prisma's
 * `Subscription` relation (nullable — a brand-new user's row may not exist
 * yet, see `app/services/subscription_service.py`'s docstring for why),
 * defaulting to "FREE" the same way the backend's
 * `subscription_service.get_subscription_tier` does when no row exists.
 */
export interface AdminUserSummary {
  id: string;
  email: string;
  role: "USER" | "ADMIN";
  tier: "FREE" | "PREMIUM";
}
