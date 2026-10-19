import { bucketRules, categoryLabel, categoryNameMap } from "../rules-browser";
import type { RuleData } from "../api";

jest.mock("../api", () => ({}));

const rule = (id: string, over: Partial<RuleData>): RuleData => ({
  id,
  user_id: "other",
  name: id,
  category_id: null,
  sentiment: "neutral",
  strength: 5,
  summary: "s",
  is_admin_rule: false,
  ...over,
});

describe("bucketRules", () => {
  const rules = [
    rule("mine", { user_id: "me" }),
    rule("admin", { is_admin_rule: true, user_id: "boss" }),
    rule("admin-mine", { is_admin_rule: true, user_id: "me" }),
    rule("someone-elses", { user_id: "other" }),
  ];

  it("puts own non-admin rules in 'mine' and admin-flagged ones in 'admin'", () => {
    const { mine, admin } = bucketRules(rules, "me");
    expect(mine.map((r) => r.id)).toEqual(["mine"]);
    expect(admin.map((r) => r.id)).toEqual(["admin", "admin-mine"]);
  });

  it("drops other users' private rules from both buckets", () => {
    const { mine, admin } = bucketRules(rules, "me");
    expect([...mine, ...admin].some((r) => r.id === "someone-elses")).toBe(false);
  });

  it("has no 'mine' without a user id", () => {
    expect(bucketRules(rules, undefined).mine).toEqual([]);
  });
});

describe("categoryLabel", () => {
  const names = categoryNameMap([{ id: "c1", name: "Career" }]);
  it("resolves names and falls back to Uncategorized", () => {
    expect(categoryLabel({ category_id: "c1" }, names)).toBe("Career");
    expect(categoryLabel({ category_id: "gone" }, names)).toBe("Uncategorized");
    expect(categoryLabel({ category_id: null }, names)).toBe("Uncategorized");
  });
});
