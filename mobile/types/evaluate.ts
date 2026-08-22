/**
 * Types for the rule-evaluation results flow (Task 23) — mirrors
 * `frontend/types/evaluate.ts` (Task 16), narrowed to the fields the mobile
 * results screen (`app/(tabs)/kundlis/[id]/results.tsx`) and its
 * `ResultCard` actually render. `condition_tree`, `user_id`, `category_id`,
 * `created_at`, and `updated_at` are intentionally omitted — no mobile
 * screen reads, renders, or decodes any of them (mirrors the same
 * narrowing `RuleCardData` applies on web for `condition_tree`
 * specifically). Extra fields present on the real FastAPI/proxy response
 * are simply ignored at runtime; TypeScript's structural typing does not
 * require them to be declared here.
 *
 * The rule builder is out of scope for mobile (Task 22's scope note), so
 * unlike the web copy this file defines `Sentiment` locally rather than
 * importing it from a `rule-builder` types module that doesn't exist here.
 */

export type Sentiment = "positive" | "negative" | "neutral";

export interface MatchedRule {
  id: string;
  name: string;
  sentiment: Sentiment;
  strength: number;
  summary: string;
  is_admin_rule: boolean;
}

/** Response shape of `POST /api/evaluate` (via the Next.js proxy) — matched rules grouped by category name. */
export type EvaluateResults = Record<string, MatchedRule[]>;

/**
 * Shape held in `mobile/lib/evaluate-store.ts`'s in-memory bridge between
 * the run-rules screen and the results screen — the RN analogue of
 * `frontend/types/evaluate.ts`'s `StoredEvaluateResult`/`sessionStorage`
 * bridge (Task 16), since React Native has no `sessionStorage`.
 */
export interface StoredEvaluateResult {
  kundliId: string;
  divisionalChart: string;
  generatedAt: string;
  results: EvaluateResults;
}
