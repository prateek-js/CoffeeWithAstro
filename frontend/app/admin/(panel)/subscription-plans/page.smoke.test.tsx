/**
 * @jest-environment jsdom
 */
/**
 * Smoke test pinning the current behaviour of the admin subscription-plans
 * page before the admin UI cleanup. Asserts on test ids, ARIA roles and
 * the page title only, so a restyle that keeps behaviour must keep it green.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import type { SubscriptionPlan } from "@/types/subscription";

import AdminSubscriptionPlansPage from "./page";

function makePlan(overrides: Partial<SubscriptionPlan> = {}): SubscriptionPlan {
  return {
    id: "plan-1",
    slug: "premium-monthly",
    name: "Premium Monthly",
    cadence: "MONTHLY",
    duration_days: 30,
    price_in_rupees: 299,
    active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

const PLANS: SubscriptionPlan[] = [
  makePlan(),
  makePlan({
    id: "plan-2",
    slug: "premium-yearly",
    name: "Premium Yearly",
    cadence: "YEARLY",
    duration_days: 365,
    price_in_rupees: 2499,
    active: false,
  }),
];

describe("AdminSubscriptionPlansPage smoke", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn();
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("renders the title", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => PLANS });

    render(<AdminSubscriptionPlansPage />);

    expect(screen.getByRole("heading", { name: "Subscription Plans" })).toBeInTheDocument();
    expect(await screen.findByTestId("plan-active-toggle-premium-monthly")).toBeInTheDocument();
  });

  it("renders the fixture list with each plan's active state", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => PLANS });

    render(<AdminSubscriptionPlansPage />);

    const list = await screen.findByTestId("plans-list");
    await waitFor(() => expect(within(list).getAllByRole("listitem")).toHaveLength(2));
    expect(within(list).getByText("Premium Monthly")).toBeInTheDocument();
    expect(within(list).getByText("Premium Yearly")).toBeInTheDocument();
    expect(screen.getByTestId("plan-active-toggle-premium-monthly")).toBeChecked();
    expect(screen.getByTestId("plan-active-toggle-premium-yearly")).not.toBeChecked();
    expect(mockedFetch).toHaveBeenCalledWith("/api/admin/subscription-plans");
  });

  it("shows the loading state while the request is pending", () => {
    mockedFetch.mockReturnValue(new Promise(() => {}));

    render(<AdminSubscriptionPlansPage />);

    expect(screen.getByText("Loading...")).toBeInTheDocument();
  });

  it("shows an empty state when there are no plans", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => [] });

    render(<AdminSubscriptionPlansPage />);

    expect(await screen.findByText("No plans yet.")).toBeInTheDocument();
  });

  it("shows the error state when the load responds with a failure", async () => {
    mockedFetch.mockResolvedValue({ ok: false });

    render(<AdminSubscriptionPlansPage />);

    expect(await screen.findByText("Failed to load subscription plans.")).toBeInTheDocument();
    expect(screen.queryByText("No plans yet.")).not.toBeInTheDocument();
  });

  it("shows the error state when the load request rejects", async () => {
    mockedFetch.mockRejectedValue(new Error("network down"));

    render(<AdminSubscriptionPlansPage />);

    expect(await screen.findByText("Failed to load subscription plans.")).toBeInTheDocument();
  });

  it("opens the add form, previews the slug and POSTs a new plan", async () => {
    mockedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        return Promise.resolve({
          ok: true,
          json: async () =>
            makePlan({
              id: "plan-3",
              slug: "gold-quarterly",
              name: "Gold Quarterly",
              cadence: "QUARTERLY",
              duration_days: 90,
              price_in_rupees: 699,
            }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => PLANS });
    });

    render(<AdminSubscriptionPlansPage />);

    expect(screen.queryByTestId("plan-form")).not.toBeInTheDocument();
    fireEvent.click(await screen.findByTestId("add-plan-button"));

    expect(screen.getByTestId("plan-form")).toBeInTheDocument();
    expect(screen.getByTestId("plan-submit")).toBeDisabled();
    expect(screen.getByTestId("plan-cadence-select")).toHaveValue("MONTHLY");

    fireEvent.change(screen.getByTestId("plan-name-input"), { target: { value: "Gold Quarterly" } });
    expect(screen.getByTestId("plan-slug-input")).toHaveTextContent("gold-quarterly");
    fireEvent.change(screen.getByTestId("plan-cadence-select"), { target: { value: "QUARTERLY" } });
    fireEvent.change(screen.getByTestId("plan-price-input"), { target: { value: "699" } });
    expect(screen.getByTestId("plan-submit")).toBeEnabled();
    fireEvent.click(screen.getByTestId("plan-submit"));

    await waitFor(() => expect(screen.queryByTestId("plan-form")).not.toBeInTheDocument());
    expect(screen.getByTestId("plan-active-toggle-gold-quarterly")).toBeChecked();
    expect(mockedFetch).toHaveBeenCalledWith(
      "/api/admin/subscription-plans",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          slug: "gold-quarterly",
          name: "Gold Quarterly",
          cadence: "QUARTERLY",
          price_in_rupees: 699,
        }),
      }),
    );
  });

  it("shows a creation error and keeps the form open when the POST fails", async () => {
    mockedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") return Promise.resolve({ ok: false });
      return Promise.resolve({ ok: true, json: async () => PLANS });
    });

    render(<AdminSubscriptionPlansPage />);

    fireEvent.click(await screen.findByTestId("add-plan-button"));
    fireEvent.change(screen.getByTestId("plan-name-input"), { target: { value: "Broken" } });
    fireEvent.change(screen.getByTestId("plan-price-input"), { target: { value: "10" } });
    fireEvent.click(screen.getByTestId("plan-submit"));

    expect(
      await screen.findByText("Failed to create plan. Please try again."),
    ).toBeInTheDocument();
    expect(screen.getByTestId("plan-form")).toBeInTheDocument();
  });

  it("toggles a plan's active state via PATCH and applies the response", async () => {
    mockedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        return Promise.resolve({ ok: true, json: async () => makePlan({ active: false }) });
      }
      return Promise.resolve({ ok: true, json: async () => PLANS });
    });

    render(<AdminSubscriptionPlansPage />);

    const toggle = await screen.findByTestId("plan-active-toggle-premium-monthly");
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);

    await waitFor(() =>
      expect(screen.getByTestId("plan-active-toggle-premium-monthly")).not.toBeChecked(),
    );
    expect(mockedFetch).toHaveBeenCalledWith(
      "/api/admin/subscription-plans/plan-1",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ active: false }),
      }),
    );
  });

  it("shows a row error and leaves the toggle unchanged when the PATCH fails", async () => {
    mockedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") return Promise.resolve({ ok: false });
      return Promise.resolve({ ok: true, json: async () => PLANS });
    });

    render(<AdminSubscriptionPlansPage />);

    fireEvent.click(await screen.findByTestId("plan-active-toggle-premium-monthly"));

    expect(await screen.findByText("Failed to update plan.")).toBeInTheDocument();
    expect(screen.getByTestId("plan-active-toggle-premium-monthly")).toBeChecked();
  });
});
