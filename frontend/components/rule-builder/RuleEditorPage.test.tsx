/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, waitFor } from "@testing-library/react";

import type { RawRule } from "@/types/rule-builder";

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

    // While the session is still resolving, no fetch should have been
    // issued yet, and the tree must not have been loaded.
    expect(global.fetch).not.toHaveBeenCalled();
    expect(loadTreeMock).not.toHaveBeenCalled();
  });
});
