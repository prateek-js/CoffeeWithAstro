/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, waitFor, within } from "@testing-library/react";

import type { CategoryOption, RawRule } from "@/types/rule-builder";

const loadTreeMock = jest.fn();
const useSessionMock = jest.fn();
const routerPushMock = jest.fn();

jest.mock("next-auth/react", () => ({
  useSession: () => useSessionMock(),
}));

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: routerPushMock }),
}));

// `useRuleBuilder` owns the React Flow node/edge state; it's mocked here so
// this suite can assert on `loadTree` (the entry point that decodes a
// condition_tree into the canvas) without needing a real React Flow
// instance under jsdom.
jest.mock("@/hooks/useRuleBuilder", () => ({
  useRuleBuilder: () => ({
    nodes: [],
    edges: [],
    onNodesChange: jest.fn(),
    onEdgesChange: jest.fn(),
    onBeforeDelete: jest.fn(),
    rootId: "root",
    addChild: jest.fn(),
    updateLeafData: jest.fn(),
    serializeTree: jest.fn(() => ({ type: "AND", children: [] })),
    loadTree: loadTreeMock,
  }),
}));

// `RuleEditorPage` mounts the real canvas via `next/dynamic({ ssr: false })`,
// which pulls in React Flow (browser-only layout APIs jsdom doesn't fully
// provide). Stubbed out since this suite only cares about whether/when
// `loadTree` is called, not the canvas's own rendering.
jest.mock("@/components/rule-builder/RuleBuilderCanvas", () => ({
  RuleBuilderCanvas: () => <div data-testid="mock-canvas" />,
}));

import { RuleEditorPage } from "./RuleEditorPage";

function makeRule(overrides: Partial<RawRule> = {}): RawRule {
  return {
    id: "rule-1",
    user_id: "admin-1",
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

describe("RuleEditorPage — admin-rule condition_tree exposure guard", () => {
  beforeEach(() => {
    loadTreeMock.mockClear();
    routerPushMock.mockClear();
    global.fetch = jest.fn();
  });

  it("does not decode an admin rule's condition_tree into the canvas for a non-admin caller", async () => {
    useSessionMock.mockReturnValue({
      data: { user: { id: "u1", role: "USER" } },
      status: "authenticated",
    });
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => makeRule({ is_admin_rule: true }),
    });

    render(<RuleEditorPage mode="edit" ruleId="rule-1" />);

    await waitFor(() => {
      expect(screen.getByTestId("admin-rule-readonly-notice")).toBeInTheDocument();
    });

    expect(loadTreeMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId("mock-canvas")).not.toBeInTheDocument();
  });

  it("still decodes the condition_tree for a non-admin caller's own (non-admin) rule", async () => {
    useSessionMock.mockReturnValue({
      data: { user: { id: "u1", role: "USER" } },
      status: "authenticated",
    });
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => makeRule({ is_admin_rule: false, user_id: "u1" }),
    });

    render(<RuleEditorPage mode="edit" ruleId="rule-1" />);

    await waitFor(() => {
      expect(screen.getByTestId("mock-canvas")).toBeInTheDocument();
    });

    expect(loadTreeMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("admin-rule-readonly-notice")).not.toBeInTheDocument();
  });

  it("still decodes an admin rule's condition_tree for an admin caller", async () => {
    useSessionMock.mockReturnValue({
      data: { user: { id: "admin-1", role: "ADMIN" } },
      status: "authenticated",
    });
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => makeRule({ is_admin_rule: true }),
    });

    render(<RuleEditorPage mode="edit" ruleId="rule-1" />);

    await waitFor(() => {
      expect(screen.getByTestId("mock-canvas")).toBeInTheDocument();
    });

    expect(loadTreeMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("admin-rule-readonly-notice")).not.toBeInTheDocument();
  });

  it("waits for the session's role to resolve before deciding, instead of treating a still-loading session as non-admin", async () => {
    useSessionMock.mockReturnValue({ data: undefined, status: "loading" });
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => makeRule({ is_admin_rule: true }),
    });

    render(<RuleEditorPage mode="edit" ruleId="rule-1" />);

    // While the session is still resolving, the rule fetch (whose decoding
    // decision depends on the resolved role) must not have been issued yet,
    // and the tree must not have been loaded. The categories fetch (fix
    // iteration 1) is deliberately independent of session/role and is
    // allowed to proceed regardless — see RuleEditorPage's dedicated
    // categories effect and RulesList's identical precedent. Wait for that
    // independent fetch to settle before the test ends, so its state update
    // doesn't land after the test body returns (React `act` warning).
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith("/api/categories");
    });
    expect(global.fetch).not.toHaveBeenCalledWith("/api/rules/rule-1");
    expect(loadTreeMock).not.toHaveBeenCalled();
  });
});

/**
 * Fix iteration 1 (task-17-review-iter-1.md, Critical finding): the review
 * found that `RuleEditorPage` never fetched/passed real categories to
 * `RuleMetaForm`, so the dropdown always rendered only "Uncategorized" no
 * matter what existed in the database. These tests cover the actual fetch +
 * prop-wiring + loading-gate behavior added to fix that, mirroring the
 * URL-based `mockFetches` pattern `RulesList.test.tsx` already uses for its
 * own `/api/categories` fetch.
 */
describe("RuleEditorPage — category dropdown wiring (fix iteration 1)", () => {
  function mockFetches({
    rule,
    categories = [],
  }: {
    rule?: RawRule;
    categories?: CategoryOption[];
  } = {}) {
    global.fetch = jest.fn((url: string) => {
      if (url === "/api/categories") {
        return Promise.resolve({ ok: true, status: 200, json: async () => categories });
      }
      if (rule && url === `/api/rules/${rule.id}`) {
        return Promise.resolve({ ok: true, status: 200, json: async () => rule });
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    }) as unknown as typeof fetch;
  }

  beforeEach(() => {
    loadTreeMock.mockClear();
    routerPushMock.mockClear();
  });

  it("passes real fetched categories (not just \"Uncategorized\") to RuleMetaForm's dropdown in create mode", async () => {
    useSessionMock.mockReturnValue({
      data: { user: { id: "u1", role: "USER" } },
      status: "authenticated",
    });
    mockFetches({
      categories: [
        { id: "cat-1", name: "Career" },
        { id: "cat-2", name: "Health" },
      ],
    });

    render(<RuleEditorPage mode="create" />);

    await waitFor(() => {
      expect(screen.getByTestId("rule-category-select")).toBeInTheDocument();
    });

    const select = screen.getByTestId("rule-category-select");
    expect(within(select).getByText("Career")).toBeInTheDocument();
    expect(within(select).getByText("Health")).toBeInTheDocument();
    expect(within(select).getByText("Uncategorized")).toBeInTheDocument();
  });

  it("passes real fetched categories to RuleMetaForm's dropdown in edit mode, alongside the loaded rule", async () => {
    useSessionMock.mockReturnValue({
      data: { user: { id: "u1", role: "USER" } },
      status: "authenticated",
    });
    const rule = makeRule({ id: "rule-2", user_id: "u1", category_id: "cat-1" });
    mockFetches({
      rule,
      categories: [{ id: "cat-1", name: "Career" }],
    });

    render(<RuleEditorPage mode="edit" ruleId="rule-2" />);

    await waitFor(() => {
      expect(screen.getByTestId("mock-canvas")).toBeInTheDocument();
    });

    const select = screen.getByTestId("rule-category-select") as HTMLSelectElement;
    expect(within(select).getByText("Career")).toBeInTheDocument();
    expect(select.value).toBe("cat-1");
  });

  it("does not render the form (and its \"Uncategorized\"-only select) until the categories fetch resolves, so real options never flash in afterward", async () => {
    useSessionMock.mockReturnValue({
      data: { user: { id: "u1", role: "USER" } },
      status: "authenticated",
    });

    let resolveCategories!: (categories: CategoryOption[]) => void;
    global.fetch = jest.fn((url: string) => {
      if (url === "/api/categories") {
        return new Promise((resolve) => {
          resolveCategories = (categories) =>
            resolve({ ok: true, status: 200, json: async () => categories });
        });
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    }) as unknown as typeof fetch;

    render(<RuleEditorPage mode="create" />);

    // Still waiting on the categories fetch: the form (and its select) must
    // not be mounted yet at all — not even with "Uncategorized" alone.
    expect(screen.queryByTestId("rule-category-select")).not.toBeInTheDocument();
    expect(screen.getByText("Loading rule…")).toBeInTheDocument();

    resolveCategories([{ id: "cat-1", name: "Career" }]);

    await waitFor(() => {
      expect(screen.getByTestId("rule-category-select")).toBeInTheDocument();
    });
    expect(within(screen.getByTestId("rule-category-select")).getByText("Career")).toBeInTheDocument();
  });
});
