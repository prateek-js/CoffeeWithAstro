/**
 * Types for the rule-evaluation results flow (Task 16): the "Run Rules"
 * form (`RunRulesForm`) and the results display (`ResultsView`).
 *
 * `MatchedRule` mirrors `backend/app/routers/evaluate.py`'s
 * `EvaluatedRuleResponse` — identical to `RawRule` (types/rule-builder.ts,
 * Task 15) except `condition_tree` is nullable, since it is redacted to
 * `null` for admin rules when the caller is not an admin
 * (requirements.md #19a; see evaluate.py's docstring).
 */
import type { ConditionTreeNode, Sentiment } from "@/types/rule-builder";

export interface MatchedRule {
  id: string;
  user_id: string;
  name: string;
  category_id: string | null;
  condition_tree: ConditionTreeNode | null;
  sentiment: Sentiment;
  strength: number;
  summary: string;
  is_admin_rule: boolean;
  created_at: string;
  updated_at: string;
}

/** Response shape of `POST /api/evaluate` — matched rules grouped by category name. */
export type EvaluateResults = Record<string, MatchedRule[]>;

/**
 * Shape persisted to `sessionStorage` by `RunRulesForm` after a successful
 * evaluate call, and read back by `ResultsView` on the separate results
 * page. Using `sessionStorage` (rather than re-running `POST /evaluate`
 * from the results page, or a client-side state store — this codebase has
 * none) lets the two pages stay independent routes without a duplicate
 * evaluation call or new state-management dependency.
 */
export interface StoredEvaluateResult {
  kundliId: string;
  divisionalChart: string;
  generatedAt: string;
  results: EvaluateResults;
}

export function evaluateResultStorageKey(kundliId: string): string {
  return `astro:evaluate-result:${kundliId}`;
}
