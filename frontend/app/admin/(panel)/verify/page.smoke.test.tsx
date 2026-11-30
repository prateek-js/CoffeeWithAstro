/**
 * @jest-environment jsdom
 */
/**
 * Smoke test pinning the current behaviour of the admin rule-verification
 * page (added in Task 9 of the admin UI cleanup, before its conversion).
 * Asserts on test ids, ARIA labels/roles and visible wordings only, so a
 * restyle that keeps behaviour must keep it green.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import type { AdminKundliOption } from "@/types/admin-verify";

import AdminVerifyPage from "./page";

const RULES = [
  {
    id: "rule-1",
    name: "Saturn Tenth House",
    is_admin_rule: true,
    user_email: "admin@example.com",
    user_id: "user-1",
  },
  {
    id: "rule-2",
    name: "Mars Sixth House",
    is_admin_rule: false,
    user_email: null,
    user_id: "user-2",
  },
];

const KUNDLIS: AdminKundliOption[] = [
  { id: "kd-1", name: "kundli-1", place_of_birth: "Delhi", user_email: "a@example.com" },
  { id: "kd-2", name: "kundli-2", place_of_birth: "Mumbai", user_email: null },
];

function mockLoad(mockedFetch: jest.Mock): void {
  mockedFetch.mockImplementation((input: RequestInfo | URL) => {
    const url = String(input);
    if (url === "/api/admin/verify") {
      return Promise.resolve({ ok: true, json: async () => KUNDLIS });
    }
    return Promise.resolve({ ok: true, json: async () => RULES });
  });
}

describe("AdminVerifyPage smoke", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn();
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("renders the title, the rule options and a checkbox per kundli", async () => {
    mockLoad(mockedFetch);

    render(<AdminVerifyPage />);

    expect(screen.getByRole("heading", { name: "Rule Verification" })).toBeInTheDocument();

    const ruleSelect = await screen.findByLabelText("Rule to verify");
    expect(
      within(ruleSelect).getByRole("option", { name: "Saturn Tenth House (Admin)" }),
    ).toBeInTheDocument();
    expect(
      within(ruleSelect).getByRole("option", { name: "Mars Sixth House (user-2)" }),
    ).toBeInTheDocument();

    expect(screen.getByLabelText("Verify against kundli-1")).toBeInTheDocument();
    expect(screen.getByLabelText("Verify against kundli-2")).toBeInTheDocument();
    expect(screen.getByText("Kundlis (0 selected)")).toBeInTheDocument();

    expect(mockedFetch).toHaveBeenCalledWith("/api/admin/rules");
    expect(mockedFetch).toHaveBeenCalledWith("/api/admin/verify");
  });

  it("shows the loading state while the requests are pending", () => {
    mockedFetch.mockReturnValue(new Promise(() => {}));

    render(<AdminVerifyPage />);

    expect(screen.getByText("Loading...")).toBeInTheDocument();
    expect(screen.queryByLabelText("Rule to verify")).not.toBeInTheDocument();
  });

  it("shows the error state when the load requests fail", async () => {
    mockedFetch.mockResolvedValue({ ok: false });

    render(<AdminVerifyPage />);

    expect(await screen.findByText("Failed to load rules and kundlis.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Rule to verify")).not.toBeInTheDocument();
  });

  it("shows the error state when a load request rejects", async () => {
    mockedFetch.mockRejectedValue(new Error("network down"));

    render(<AdminVerifyPage />);

    expect(await screen.findByText("Failed to load rules and kundlis.")).toBeInTheDocument();
  });

  it("notes when there are no saved kundlis to verify against", async () => {
    mockedFetch.mockImplementation((input: RequestInfo | URL) => {
      if (String(input) === "/api/admin/verify") {
        return Promise.resolve({ ok: true, json: async () => [] });
      }
      return Promise.resolve({ ok: true, json: async () => RULES });
    });

    render(<AdminVerifyPage />);

    expect(await screen.findByText("No saved kundlis yet.")).toBeInTheDocument();
  });

  it("runs verification only after a rule and at least one kundli are selected", async () => {
    mockedFetch.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as { kundli_id: string };
        if (body.kundli_id === "kd-1") {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              kundli_id: "kd-1",
              matched: true,
              category: "Career",
              rule: { strength: 7, summary: "Strong Saturn placement." },
            }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({ kundli_id: "kd-2", matched: false }),
        });
      }
      const url = String(input);
      if (url === "/api/admin/verify") {
        return Promise.resolve({ ok: true, json: async () => KUNDLIS });
      }
      return Promise.resolve({ ok: true, json: async () => RULES });
    });

    render(<AdminVerifyPage />);

    const button = await screen.findByRole("button", { name: "Verify rule" });
    expect(button).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Rule to verify"), { target: { value: "rule-1" } });
    expect(button).toBeDisabled();

    fireEvent.click(screen.getByLabelText("Verify against kundli-1"));
    fireEvent.click(screen.getByLabelText("Verify against kundli-2"));
    expect(button).toBeEnabled();

    fireEvent.click(button);

    expect(await screen.findByTestId("verify-results")).toBeInTheDocument();
    expect(screen.getByText(/MATCHED — Career/)).toBeInTheDocument();
    expect(screen.getByText(/strength 7/)).toBeInTheDocument();
    expect(screen.getByText("not matched")).toBeInTheDocument();
    expect(mockedFetch).toHaveBeenCalledWith(
      "/api/admin/verify",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ rule_id: "rule-1", kundli_id: "kd-1" }),
      }),
    );
    expect(mockedFetch).toHaveBeenCalledWith(
      "/api/admin/verify",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ rule_id: "rule-1", kundli_id: "kd-2" }),
      }),
    );
  });

  it("shows a per-kundli error when the verification POST fails", async () => {
    mockedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") return Promise.resolve({ ok: false, status: 500 });
      const url = String(_input);
      if (url === "/api/admin/verify") {
        return Promise.resolve({ ok: true, json: async () => KUNDLIS });
      }
      return Promise.resolve({ ok: true, json: async () => RULES });
    });

    render(<AdminVerifyPage />);

    fireEvent.change(await screen.findByLabelText("Rule to verify"), {
      target: { value: "rule-1" },
    });
    fireEvent.click(screen.getByLabelText("Verify against kundli-1"));
    fireEvent.click(screen.getByRole("button", { name: "Verify rule" }));

    await waitFor(() => expect(screen.getByTestId("verify-results")).toBeInTheDocument());
    expect(screen.getByText("HTTP 500")).toBeInTheDocument();
  });
});
