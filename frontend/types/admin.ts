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
 *
 * TASK-055: `profileType` is the user's experience profile
 * (ASTROLOGER = full practitioner UI, GENERAL = plain-language), changed
 * live via `PATCH /api/admin/users/[id]/profile`.
 */
export interface AdminUserSummary {
  id: string;
  email: string;
  role: "USER" | "ADMIN";
  profileType: "ASTROLOGER" | "GENERAL";
  tier: "FREE" | "PREMIUM";
}

/**
 * Row shape for the admin discount-code table (Task D), as returned by
 * `GET /api/admin/discount-codes`. Mirrors
 * `backend/app/schemas/discount_code.py::DiscountCodeResponse` field-for-field
 * (plain snake_case, no aliasing).
 */
export interface AdminDiscountCode {
  id: string;
  code: string;
  discount_type: "PERCENT" | "FIXED_AMOUNT";
  discount_value: number;
  max_redemptions: number | null;
  redeemed_count: number;
  active: boolean;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

/** Safe grant metadata returned by the integration management API. */
export interface AdminIntegrationGrant {
  id: string;
  clientId: string;
  scopes: string[];
  createdAt: string;
  revokedAt: string | null;
}

/** Integration accounts never expose credentials or internal email addresses. */
export interface AdminIntegrationSummary {
  id: string;
  login: string;
  status: "ENABLED" | "DISABLED";
  tier: "FREE" | "PREMIUM";
  createdAt: string;
  grants: AdminIntegrationGrant[];
}

/** Safe operator metadata. No credential hashes or internal authority fields. */
export interface AdminOperatorSummary {
  id: string;
  login: string;
  name: string | null;
  kind: "ADMIN_OPERATOR";
  environmentManaged?: true;
  status: "ENABLED" | "DISABLED";
  createdAt: string;
  updatedAt: string;
}

/** Read-only lifecycle facts, never raw requests, IPs, or credentials. */
export interface AdminOperatorAuditEvent {
  id: string;
  actorUserId: string;
  targetOperatorId: string;
  action: string;
  outcome: string;
  createdAt: string;
}
