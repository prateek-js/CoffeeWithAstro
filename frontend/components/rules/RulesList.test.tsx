/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, waitFor, within } from "@testing-library/react";

import type { RawRule } from "@/types/rule-builder";

const useSessionMock = jest.fn();

jest.mock("next-auth/react", () => ({
  useSession: () => useSessionMock(),
}));

import { RulesList } from "./RulesList";

function makeRule(overrides: Partial<RawRule> = {}): RawRule {
  return {
    id: "rule-1",
    user_id: "u1",
    name: "Some rule",
    category_id: null,
    condition_tree: { type: "AND", children: [] },
    sentiment: "positive",
    strength: 5,
    summary: "summary",
    is_admin_rule: false,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

/**
 * `RulesList` issues two parallel fetches (`/api/rules`, `/api/categories`);
 * this mocks both from a single call so tests can control the rules
 * response without caring about categories.
 */
function mockFetches(rules: RawRule[]) {
  global.fetch = jest.fn((url: string) => {
    if (url === "/api/rules") {
      return Promise.resolve({ ok: true, status: 200, json: async () => rules });
    }
    if (url === "/api/categories") {
      return Promise.resolve({ ok: true, status: 200, json: async () => [] });
    }
    return Promise.reject(new Error(`Unexpected fetch: ${url}`));
  }) as unknown as typeof fetch;
}

describe("RulesList — admin-vs-own rule bucketing (fix iteration 1)", () => {
  afterEach(() => {
    jest.resetAllMocks();
  });

  it("for a non-admin caller: own rule goes to 'Your rules' (canModify), admin rule goes to 'Admin rules' (not canModify)", async () => {
    useSessionMock.mockReturnValue({
      data: { user: { id: "u1", role: "USER" } },
      status: "authenticated",
    });
    mockFetches([
      makeRule({ id: "own-1", user_id: "u1", name: "My rule", is_admin_rule: false }),
      makeRule({ id: "admin-1", user_id: "admin-x", name: "An admin rule", is_admin_rule: true }),
    ]);

    render(<RulesList />);

    await waitFor(() => {
      expect(screen.getByText("My rule")).toBeInTheDocument();
    });

    const yourRulesSection = screen.getByRole("heading", { name: "Your rules" }).closest("section")!;
    const adminRulesSection = screen.getByRole("heading", { name: "Admin rules" }).closest("section")!;

    expect(within(yourRulesSection).getByText("My rule")).toBeInTheDocument();
    expect(within(yourRulesSection).getByText("Edit")).toBeInTheDocument();

    expect(within(adminRulesSection).getByText("An admin rule")).toBeInTheDocument();
    expect(within(adminRulesSection).queryByText("Edit")).not.toBeInTheDocument();
  });

  it("for an ADMIN caller: another user's personal rule is excluded from both sections entirely (regression for the reviewed bug)", async () => {
    useSessionMock.mockReturnValue({
      data: { user: { id: "admin-1", role: "ADMIN" } },
      status: "authenticated",
    });
    mockFetches([
      // Another user's private rule — GET /rules returns this to an admin
      // caller (rule_service.list_rules's admin branch has no filter), but
      // it must never be shown as "yours" or in "Admin rules".
      makeRule({
        id: "other-user-1",
        user_id: "some-other-user",
        name: "Someone else's private rule",
        is_admin_rule: false,
      }),
      // The admin's own rule — is_admin_rule is always true for rules an
      // admin creates (rule_service.create_rule), so it belongs in "Admin
      // rules", not "Your rules".
      makeRule({
        id: "admin-own-1",
        user_id: "admin-1",
        name: "My admin rule",
        is_admin_rule: true,
      }),
      // Another admin's admin rule — any admin can modify any admin rule.
      makeRule({
        id: "admin-other-1",
        user_id: "admin-2",
        name: "Another admin's rule",
        is_admin_rule: true,
      }),
    ]);

    render(<RulesList />);

    await waitFor(() => {
      expect(screen.getByText("My admin rule")).toBeInTheDocument();
    });

    // The other user's private rule must never render anywhere on the page.
    expect(screen.queryByText("Someone else's private rule")).not.toBeInTheDocument();

    const yourRulesSection = screen.getByRole("heading", { name: "Your rules" }).closest("section")!;
    const adminRulesSection = screen.getByRole("heading", { name: "Admin rules" }).closest("section")!;

    // "Your rules" is empty for this admin — they have no non-admin-flagged
    // rule of their own in this dataset.
    expect(within(yourRulesSection).getByText(/haven't created any rules yet/i)).toBeInTheDocument();

    // Both admin rules (the admin's own and another admin's) appear under
    // "Admin rules", each with Edit/Delete rendered since the viewer is an
    // admin (`_assert_can_modify` allows any admin to modify any admin rule).
    expect(within(adminRulesSection).getByText("My admin rule")).toBeInTheDocument();
    expect(within(adminRulesSection).getByText("Another admin's rule")).toBeInTheDocument();
    expect(within(adminRulesSection).getAllByText("Edit")).toHaveLength(2);
  });

  it("for a non-admin caller who owns a legacy rule with is_admin_rule=false: it appears in 'Your rules' with canModify", async () => {
    // Regression guard for the "own rule created before an is_admin_rule
    // flip" edge case: bucketing must key off `user_id === session.user.id`,
    // not assume every own-rule is auto-excluded.
    useSessionMock.mockReturnValue({
      data: { user: { id: "u1", role: "USER" } },
      status: "authenticated",
    });
    mockFetches([makeRule({ id: "own-1", user_id: "u1", name: "My legacy rule", is_admin_rule: false })]);

    render(<RulesList />);

    await waitFor(() => {
      expect(screen.getByText("My legacy rule")).toBeInTheDocument();
    });

    const yourRulesSection = screen.getByRole("heading", { name: "Your rules" }).closest("section")!;
    expect(within(yourRulesSection).getByText("My legacy rule")).toBeInTheDocument();
    expect(within(yourRulesSection).getByText("Edit")).toBeInTheDocument();
  });

  it("waits for the session to resolve before rendering bucketed rules", async () => {
    useSessionMock.mockReturnValue({ data: undefined, status: "loading" });
    mockFetches([makeRule({ id: "own-1", user_id: "u1", name: "My rule", is_admin_rule: false })]);

    render(<RulesList />);

    // Fetching still proceeds (it doesn't depend on the session), but the
    // loading state must stay up — and no rule must render — until the
    // session's role/id also resolve.
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith("/api/rules");
    });

    expect(screen.getByText("Loading rules…")).toBeInTheDocument();
    expect(screen.queryByText("My rule")).not.toBeInTheDocument();
  });
});
