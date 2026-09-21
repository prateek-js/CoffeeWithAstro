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

  it("renders FREE tier badge, token balance, and Upgrade button for free user", async () => {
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

    expect(await screen.findByText("FREE")).toBeInTheDocument();
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.getByText("Upgrade")).toBeInTheDocument();
  });

  it("renders PREMIUM badge and + Credits button for premium user", async () => {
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

    expect(await screen.findByText("⭐ PREMIUM")).toBeInTheDocument();
    expect(screen.getByText("500")).toBeInTheDocument();
    expect(screen.getByText("+ Credits")).toBeInTheDocument();
  });

  it("opens TokenPurchaseModal when clicking on the credit balance", async () => {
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

    const creditsButton = await screen.findByTitle(
      "Your Astro Credit Balance — click to recharge",
    );
    fireEvent.click(creditsButton);

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Buy tokens")).toBeInTheDocument();
  });
});
