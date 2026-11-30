/**
 * @jest-environment jsdom
 */
/**
 * Smoke test pinning the current behaviour of the admin all-rules page
 * before the admin UI cleanup. The page is read-only, so there is no main
 * action to exercise. Asserts on test ids, ARIA roles and the page title
 * only, so a restyle that keeps behaviour must keep it green.
 */
import "@testing-library/jest-dom";
import { render, screen, waitFor, within } from "@testing-library/react";

import type { AdminRuleSummary } from "@/types/admin";
import type { CategoryOption } from "@/types/rule-builder";

import AdminRulesPage from "./page";

const CATEGORIES: CategoryOption[] = [
  { id: "cat-1", name: "Career" },
  { id: "cat-2", name: "Health" },
];

const RULES: AdminRuleSummary[] = [
  {
    id: "rule-1",
    name: "Saturn Tenth House",
    category_id: "cat-1",
    sentiment: "positive",
    strength: 7,
    is_admin_rule: true,
    user_id: "user-1",
    user_email: "admin@example.com",
  },
  {
    id: "rule-2",
    name: "Mars Sixth House",
    category_id: null,
    sentiment: "negative",
    strength: 4,
    is_admin_rule: false,
    user_id: "user-2",
    user_email: null,
  },
];

function mockSuccess(mockedFetch: jest.Mock, rules: AdminRuleSummary[] = RULES): void {
  mockedFetch.mockImplementation((input: RequestInfo | URL) => {
    const url = String(input);
    if (url === "/api/admin/categories") {
      return Promise.resolve({ ok: true, json: async () => CATEGORIES });
    }
    return Promise.resolve({ ok: true, json: async () => rules });
  });
}

describe("AdminRulesPage smoke", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn();
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("renders the title", async () => {
    mockSuccess(mockedFetch);

    render(<AdminRulesPage />);

    expect(screen.getByRole("heading", { name: "All Rules" })).toBeInTheDocument();
    expect(await screen.findByTestId("admin-rules-table")).toBeInTheDocument();
  });

  it("renders every rule from the fixture with its category and owner", async () => {
    mockSuccess(mockedFetch);

    render(<AdminRulesPage />);

    const table = await screen.findByTestId("admin-rules-table");
    // One header row plus one row per rule.
    expect(within(table).getAllByRole("row")).toHaveLength(3);

    const adminRow = within(table).getByRole("row", { name: /Saturn Tenth House/ });
    expect(within(adminRow).getByText("Career")).toBeInTheDocument();
    expect(within(adminRow).getByText("Positive")).toBeInTheDocument();
    expect(within(adminRow).getByText("7")).toBeInTheDocument();
    expect(within(adminRow).getByText("admin@example.com")).toBeInTheDocument();
    expect(within(adminRow).getByText("Admin")).toBeInTheDocument();

    const userRow = within(table).getByRole("row", { name: /Mars Sixth House/ });
    expect(within(userRow).getByText("Negative")).toBeInTheDocument();
    // No owner email: the raw user id is shown instead.
    expect(within(userRow).getByText("user-2")).toBeInTheDocument();
    expect(within(userRow).getByText("User")).toBeInTheDocument();

    expect(mockedFetch).toHaveBeenCalledWith("/api/admin/rules");
    expect(mockedFetch).toHaveBeenCalledWith("/api/admin/categories");
  });

  it("shows the loading state while the requests are pending", () => {
    mockedFetch.mockReturnValue(new Promise(() => {}));

    render(<AdminRulesPage />);

    expect(screen.getByText("Loading...")).toBeInTheDocument();
    expect(screen.queryByTestId("admin-rules-table")).not.toBeInTheDocument();
  });

  it("shows an empty state and no table when there are no rules", async () => {
    mockSuccess(mockedFetch, []);

    render(<AdminRulesPage />);

    expect(await screen.findByText("No rules yet.")).toBeInTheDocument();
    expect(screen.queryByTestId("admin-rules-table")).not.toBeInTheDocument();
  });

  it("shows the error state when the rules request fails", async () => {
    mockedFetch.mockImplementation((input: RequestInfo | URL) => {
      if (String(input) === "/api/admin/rules") return Promise.resolve({ ok: false });
      return Promise.resolve({ ok: true, json: async () => CATEGORIES });
    });

    render(<AdminRulesPage />);

    expect(await screen.findByText("Failed to load rules.")).toBeInTheDocument();
    expect(screen.queryByTestId("admin-rules-table")).not.toBeInTheDocument();
  });

  it("shows the error state when the categories request fails", async () => {
    mockedFetch.mockImplementation((input: RequestInfo | URL) => {
      if (String(input) === "/api/admin/categories") return Promise.resolve({ ok: false });
      return Promise.resolve({ ok: true, json: async () => RULES });
    });

    render(<AdminRulesPage />);

    expect(await screen.findByText("Failed to load rules.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Loading...")).not.toBeInTheDocument());
    expect(screen.queryByTestId("admin-rules-table")).not.toBeInTheDocument();
  });

  it("shows the error state when a request rejects", async () => {
    mockedFetch.mockRejectedValue(new Error("network down"));

    render(<AdminRulesPage />);

    expect(await screen.findByText("Failed to load rules.")).toBeInTheDocument();
  });
});
