import type { Metadata } from "next";

import RuleVerifier from "@/components/admin/RuleVerifier";

export const metadata: Metadata = { title: "Rule Verification — Admin" };

/**
 * Rule Verification tab (Task 41). Role gating is enforced by
 * `middleware.ts` (`/admin/:path*` matcher) and mirrored defense-in-depth
 * by `app/admin/layout.tsx`; by the time this page renders the caller is a
 * guaranteed authenticated ADMIN, matching every other `/admin/*` page.
 *
 * The rule evaluation itself runs against the REAL backend pipeline
 * (Task 16's `POST /evaluate`) via `POST /api/admin/verify` — see
 * `RuleVerifier`.
 *
 * Task 9 of the admin portal UI cleanup: the markup lives in
 * `RuleVerifier`, which is now styled from the shared admin kit; this
 * frame is unchanged.
 */
export default function AdminVerifyPage() {
  return <RuleVerifier />;
}
