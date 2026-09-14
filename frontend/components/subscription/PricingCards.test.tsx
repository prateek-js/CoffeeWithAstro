/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { SubscriptionPlan } from "@/types/subscription";

const routerPushMock = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: routerPushMock }),
}));

import { PricingCards } from "./PricingCards";

function makePlan(overrides: Partial<SubscriptionPlan> = {}): SubscriptionPlan {
  return {
    id: "1",
    slug: "monthly",
    name: "Monthly",
    cadence: "MONTHLY",
    duration_days: 30,
    price_in_rupees: 499,
    active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("PricingCards", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn();
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("renders a card for each active plan returned by the plans endpoint", async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      json: async () => [
        makePlan({ slug: "monthly", name: "Monthly", price_in_rupees: 499 }),
        makePlan({
          slug: "yearly",
          name: "Yearly",
          cadence: "YEARLY",
          duration_days: 365,
          price_in_rupees: 4499,
        }),
      ],
    });

    render(<PricingCards />);

    expect(await screen.findByTestId("plan-card-monthly")).toBeInTheDocument();
    expect(screen.getByTestId("plan-card-yearly")).toBeInTheDocument();
    expect(mockedFetch).toHaveBeenCalledWith("/api/subscription/plans");
  });

  it("shows an error message when the plans fetch fails", async () => {
    mockedFetch.mockResolvedValue({ ok: false });

    render(<PricingCards />);

    expect(await screen.findByText("Failed to load plans.")).toBeInTheDocument();
  });

  it("shows an empty-state message when there are no active plans", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => [] });

    render(<PricingCards />);

    expect(
      await screen.findByText("No plans are available right now."),
    ).toBeInTheDocument();
  });

  it("posts the discount code and redirects to the returned checkout URL on subscribe", async () => {
    mockedFetch
      .mockResolvedValueOnce({ ok: true, json: async () => [makePlan()] })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({ redirect_url: "/checkout/pay-1" }),
      });

    render(<PricingCards />);

    const codeField = await screen.findByTestId("discount-code-field");
    fireEvent.change(codeField, { target: { value: "WELCOME10" } });
    fireEvent.click(screen.getByTestId("subscribe-button-monthly"));

    await waitFor(() => expect(routerPushMock).toHaveBeenCalledWith("/checkout/pay-1"));

    expect(mockedFetch).toHaveBeenNthCalledWith(
      2,
      "/api/payments/initiate",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          kind: "subscription_plan",
          reference_id: "monthly",
          discount_code: "WELCOME10",
        }),
      }),
    );
  });

  it("redirects to /signin when the subscribe request returns 401", async () => {
    mockedFetch
      .mockResolvedValueOnce({ ok: true, json: async () => [makePlan()] })
      .mockResolvedValueOnce({ status: 401, ok: false, json: async () => ({}) });

    render(<PricingCards />);

    fireEvent.click(await screen.findByTestId("subscribe-button-monthly"));

    await waitFor(() => expect(routerPushMock).toHaveBeenCalledWith("/signin"));
  });

  it("shows the server-provided error message when subscribe fails", async () => {
    mockedFetch
      .mockResolvedValueOnce({ ok: true, json: async () => [makePlan()] })
      .mockResolvedValueOnce({
        status: 422,
        ok: false,
        json: async () => ({ message: "This discount code has expired." }),
      });

    render(<PricingCards />);

    fireEvent.click(await screen.findByTestId("subscribe-button-monthly"));

    expect(
      await screen.findByText("This discount code has expired."),
    ).toBeInTheDocument();
  });
});
