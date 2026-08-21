/**
 * Types for the visual rule builder (Task 15) and the rule/condition-type
 * proxy routes it depends on.
 *
 * `ConditionTreeNode` mirrors the exact JSON shape established by
 * `backend/app/services/evaluator.py` (Task 14 — the tree's only consumer):
 *
 *   AND / OR node:  { "type": "AND" | "OR", "children": [<node>, ...] }
 *   LEAF node:      { "type": "LEAF", "conditionType": "<slug>", "params": {...} }
 *
 * The rule builder canvas MUST serialize to this exact shape — see
 * `hooks/useRuleBuilder.ts`'s `buildConditionTree`.
 */

export type Operator = "AND" | "OR";

export interface ConditionTreeOperatorNode {
  type: Operator;
  children: ConditionTreeNode[];
}

export interface ConditionTreeLeafNode {
  type: "LEAF";
  conditionType: string;
  params: Record<string, unknown>;
}

export type ConditionTreeNode = ConditionTreeOperatorNode | ConditionTreeLeafNode;

/** A condition type definition, as returned by `GET /api/condition-types`. */
export interface ConditionType {
  id: string;
  name: string;
  slug: string;
  param_schema: Record<string, unknown>;
  created_at: string;
  created_by: string;
}

export type Sentiment = "positive" | "negative" | "neutral";

/** Rule metadata captured by `RuleMetaForm`, independent of the condition tree. */
export interface RuleMetaValues {
  name: string;
  categoryId: string | null;
  sentiment: Sentiment;
  strength: number; // 1-10
  summary: string;
}

/** A category option for `RuleMetaForm`'s category dropdown. */
export interface CategoryOption {
  id: string;
  name: string;
}

/**
 * Full category shape as returned by `GET/POST /api/admin/categories`
 * (mirrors backend `CategoryResponse`, which is `CategoryOption` plus
 * `slug`). Shared here so admin pages needing `slug` extend this instead of
 * each locally redeclaring it (review iteration 1 Suggestion,
 * task-17-review-iter-1.md).
 */
export interface CategoryWithSlug extends CategoryOption {
  slug: string;
}

/** Full rule shape as returned by `GET/POST/PATCH /api/rules[/id]` (mirrors backend `RuleResponse`). */
export interface RawRule {
  id: string;
  user_id: string;
  name: string;
  category_id: string | null;
  condition_tree: ConditionTreeNode;
  sentiment: Sentiment;
  strength: number;
  summary: string;
  is_admin_rule: boolean;
  created_at: string;
  updated_at: string;
}

/** Request body for `POST /api/rules` and `PATCH /api/rules/[id]`. */
export interface RuleWritePayload {
  name: string;
  category_id: string | null;
  condition_tree: ConditionTreeNode;
  sentiment: Sentiment;
  strength: number;
  summary: string;
}
