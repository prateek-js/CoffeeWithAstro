/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

import { UserSubscriptionStatus } from "./UserSubscriptionStatus";

describe("UserSubscriptionStatus", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn();
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("renders a single collapsed chip with the free tier and credit balance", async () => {
    mockedFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        tier: "FREE",
        tokenBalance: 42,
        freeQuestionsUsed: 2,
        freeQuestionsLimit: 10,
      }),
    });

    render(<UserSubscriptionStatus />);

    const trigger = await screen.findByRole("button", { name: "Plan and credits" });
    expect(trigger).toHaveTextContent("Free");
    expect(trigger).toHaveTextContent("42 credits");
  });

  it("renders the premium tier on the collapsed chip", async () => {
    mockedFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        tier: "PREMIUM",
        tokenBalance: 500,
        freeQuestionsUsed: 0,
        freeQuestionsLimit: 10,
      }),
    });

    render(<UserSubscriptionStatus />);

    const trigger = await screen.findByRole("button", { name: "Plan and credits" });
    expect(trigger).toHaveTextContent("⭐ Premium");
    expect(trigger).toHaveTextContent("500 credits");
  });

  it("shows a Buy credits prompt on the chip when the balance is depleted", async () => {
    mockedFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        tier: "FREE",
        tokenBalance: 0,
        freeQuestionsUsed: 10,
        freeQuestionsLimit: 10,
      }),
    });

    render(<UserSubscriptionStatus />);

    const trigger = await screen.findByRole("button", { name: "Plan and credits" });
    expect(trigger).toHaveTextContent("Buy credits");
  });

  it("expands a dropdown with plan detail, credit balance, and actions on click", async () => {
    mockedFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        tier: "FREE",
        tokenBalance: 42,
        freeQuestionsUsed: 2,
        freeQuestionsLimit: 10,
      }),
    });

    render(<UserSubscriptionStatus />);

    const trigger = await screen.findByRole("button", { name: "Plan and credits" });
    fireEvent.click(trigger);

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const panel = screen.getByRole("region", { name: "Plan and credits detail" });
    expect(panel).toHaveTextContent("Free plan");
    expect(panel).toHaveTextContent("2/10 free Qs used");
    expect(panel).toHaveTextContent("42");
    expect(screen.getByRole("link", { name: /Upgrade/ })).toHaveAttribute(
      "href",
      "/dashboard/upgrade",
    );
  });

  it("opens TokenPurchaseModal when clicking Buy credits inside the dropdown", async () => {
    mockedFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          tier: "FREE",
          tokenBalance: 15,
          freeQuestionsUsed: 1,
          freeQuestionsLimit: 10,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [],
      });

    render(<UserSubscriptionStatus />);

    const trigger = await screen.findByRole("button", { name: "Plan and credits" });
    fireEvent.click(trigger);

    fireEvent.click(screen.getByRole("button", { name: "Buy credits" }));

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Buy tokens")).toBeInTheDocument();
  });

  it("closes the dropdown on outside click", async () => {
    mockedFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        tier: "FREE",
        tokenBalance: 42,
        freeQuestionsUsed: 2,
        freeQuestionsLimit: 10,
      }),
    });

    render(<UserSubscriptionStatus />);

    const trigger = await screen.findByRole("button", { name: "Plan and credits" });
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");

    fireEvent.pointerDown(document.body);

    await waitFor(() => {
      expect(trigger).toHaveAttribute("aria-expanded", "false");
    });
  });
});
