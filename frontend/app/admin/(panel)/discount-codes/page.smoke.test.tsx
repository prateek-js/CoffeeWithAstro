/**
 * @jest-environment jsdom
 */
/**
 * Smoke test pinning the current behaviour of the admin discount-codes
 * page before the admin UI cleanup. Asserts on test ids, ARIA roles and
 * the page title only, so a restyle that keeps behaviour must keep it green.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import type { AdminDiscountCode } from "@/types/admin";

import AdminDiscountCodesPage from "./page";

function makeCode(overrides: Partial<AdminDiscountCode> = {}): AdminDiscountCode {
  return {
    id: "dc-1",
    code: "WELCOME10",
    discount_type: "PERCENT",
    discount_value: 10,
    max_redemptions: 100,
    redeemed_count: 4,
    active: true,
    expires_at: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

const CODES: AdminDiscountCode[] = [
  makeCode(),
  makeCode({
    id: "dc-2",
    code: "FLAT50",
    discount_type: "FIXED_AMOUNT",
    discount_value: 50,
    max_redemptions: null,
    active: false,
  }),
];

describe("AdminDiscountCodesPage smoke", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn();
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("renders the title", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => CODES });

    render(<AdminDiscountCodesPage />);

    expect(screen.getByRole("heading", { name: "Discount Codes" })).toBeInTheDocument();
    expect(await screen.findByTestId("discount-code-active-toggle-WELCOME10")).toBeInTheDocument();
  });

  it("renders the fixture list with each code's active state", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => CODES });

    render(<AdminDiscountCodesPage />);

    const list = await screen.findByTestId("discount-codes-list");
    await waitFor(() => expect(within(list).getAllByRole("listitem")).toHaveLength(2));
    expect(within(list).getByText("WELCOME10")).toBeInTheDocument();
    expect(within(list).getByText("FLAT50")).toBeInTheDocument();
    expect(screen.getByTestId("discount-code-active-toggle-WELCOME10")).toBeChecked();
    expect(screen.getByTestId("discount-code-active-toggle-FLAT50")).not.toBeChecked();
    expect(mockedFetch).toHaveBeenCalledWith("/api/admin/discount-codes");
  });

  it("shows the loading state while the request is pending", () => {
    mockedFetch.mockReturnValue(new Promise(() => {}));

    render(<AdminDiscountCodesPage />);

    expect(screen.getByText("Loading...")).toBeInTheDocument();
  });

  it("shows an empty state when there are no codes", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => [] });

    render(<AdminDiscountCodesPage />);

    expect(await screen.findByText("No discount codes yet.")).toBeInTheDocument();
  });

  it("shows the error state when the load responds with a failure", async () => {
    mockedFetch.mockResolvedValue({ ok: false });

    render(<AdminDiscountCodesPage />);

    expect(await screen.findByText("Failed to load discount codes.")).toBeInTheDocument();
    expect(screen.queryByText("No discount codes yet.")).not.toBeInTheDocument();
  });

  it("shows the error state when the load request rejects", async () => {
    mockedFetch.mockRejectedValue(new Error("network down"));

    render(<AdminDiscountCodesPage />);

    expect(await screen.findByText("Failed to load discount codes.")).toBeInTheDocument();
  });

  it("opens the add form and POSTs a new code with the code upper-cased", async () => {
    mockedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        return Promise.resolve({
          ok: true,
          json: async () =>
            makeCode({ id: "dc-3", code: "SAVE20", discount_value: 20, max_redemptions: 5, redeemed_count: 0 }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => CODES });
    });

    render(<AdminDiscountCodesPage />);

    expect(screen.queryByTestId("discount-code-form")).not.toBeInTheDocument();
    fireEvent.click(await screen.findByTestId("add-discount-code-button"));

    expect(screen.getByTestId("discount-code-form")).toBeInTheDocument();
    expect(screen.getByTestId("discount-code-submit")).toBeDisabled();
    expect(screen.getByTestId("discount-code-type-select")).toHaveValue("PERCENT");

    fireEvent.change(screen.getByTestId("discount-code-input"), { target: { value: "save20" } });
    fireEvent.change(screen.getByTestId("discount-code-value-input"), { target: { value: "20" } });
    fireEvent.change(screen.getByTestId("discount-code-max-redemptions-input"), {
      target: { value: "5" },
    });
    expect(screen.getByTestId("discount-code-submit")).toBeEnabled();
    fireEvent.click(screen.getByTestId("discount-code-submit"));

    await waitFor(() => expect(screen.queryByTestId("discount-code-form")).not.toBeInTheDocument());
    expect(screen.getByTestId("discount-code-active-toggle-SAVE20")).toBeChecked();
    expect(mockedFetch).toHaveBeenCalledWith(
      "/api/admin/discount-codes",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          code: "SAVE20",
          discount_type: "PERCENT",
          discount_value: 20,
          max_redemptions: 5,
        }),
      }),
    );
  });

  it("shows a creation error and keeps the form open when the POST fails", async () => {
    mockedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") return Promise.resolve({ ok: false });
      return Promise.resolve({ ok: true, json: async () => CODES });
    });

    render(<AdminDiscountCodesPage />);

    fireEvent.click(await screen.findByTestId("add-discount-code-button"));
    fireEvent.change(screen.getByTestId("discount-code-input"), { target: { value: "bad" } });
    fireEvent.change(screen.getByTestId("discount-code-value-input"), { target: { value: "5" } });
    fireEvent.click(screen.getByTestId("discount-code-submit"));

    expect(
      await screen.findByText("Failed to create discount code. Please try again."),
    ).toBeInTheDocument();
    expect(screen.getByTestId("discount-code-form")).toBeInTheDocument();
  });

  it("toggles a code's active state via PATCH and applies the response", async () => {
    mockedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        return Promise.resolve({ ok: true, json: async () => makeCode({ active: false }) });
      }
      return Promise.resolve({ ok: true, json: async () => CODES });
    });

    render(<AdminDiscountCodesPage />);

    const toggle = await screen.findByTestId("discount-code-active-toggle-WELCOME10");
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);

    await waitFor(() =>
      expect(screen.getByTestId("discount-code-active-toggle-WELCOME10")).not.toBeChecked(),
    );
    expect(mockedFetch).toHaveBeenCalledWith(
      "/api/admin/discount-codes/dc-1",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ active: false }),
      }),
    );
  });

  it("shows a row error and leaves the toggle unchanged when the PATCH fails", async () => {
    mockedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") return Promise.resolve({ ok: false });
      return Promise.resolve({ ok: true, json: async () => CODES });
    });

    render(<AdminDiscountCodesPage />);

    fireEvent.click(await screen.findByTestId("discount-code-active-toggle-WELCOME10"));

    expect(await screen.findByText("Failed to update discount code.")).toBeInTheDocument();
    expect(screen.getByTestId("discount-code-active-toggle-WELCOME10")).toBeChecked();
  });
});
