import type { CategoryData, RuleData } from "@/lib/api";

export interface RuleBuckets {
  mine: RuleData[];
  admin: RuleData[];
}

/**
 * Same split as web's `RulesList`: "Your rules" are the caller's own
 * non-admin-flagged rules; "Admin rules" is everything flagged admin. An
 * admin caller also receives other users' private rules from `GET /rules`;
 * those belong in neither bucket and are left out rather than mislabeled.
 */
export function bucketRules(rules: RuleData[], userId: string | null | undefined): RuleBuckets {
  return {
    mine: rules.filter((r) => !r.is_admin_rule && !!userId && r.user_id === userId),
    admin: rules.filter((r) => r.is_admin_rule),
  };
}

export function categoryNameMap(categories: CategoryData[]): Map<string, string> {
  return new Map(categories.map((c) => [c.id, c.name]));
}

export function categoryLabel(rule: Pick<RuleData, "category_id">, names: Map<string, string>): string {
  return (rule.category_id && names.get(rule.category_id)) || "Uncategorized";
}
