/**
 * Types for the admin Rule Verification tab (Task 41).
 */

/** A saved kundli as offered to the admin by `GET /api/admin/verify`. */
export interface AdminKundliOption {
  id: string;
  name: string;
  place_of_birth: string;
  /** Owner's email; null only if the owning user no longer exists. */
  user_email: string | null;
}

/** Per-kundli verification result returned by `POST /api/admin/verify`. */
export interface VerifyRuleResult {
  kundli_id: string;
  matched: boolean;
  /** Category group the rule appeared under when matched. */
  category?: string;
  /** The matched rule (includes `condition_tree` — caller is an ADMIN). */
  rule?: Record<string, unknown>;
  /** Populated only when the request itself failed for this kundli. */
  error?: string;
}
