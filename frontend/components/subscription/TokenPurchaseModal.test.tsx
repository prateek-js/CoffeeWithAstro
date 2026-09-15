/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { CreditPack } from "@/types/subscription";

const routerPushMock = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: routerPushMock }),
}));

import { TokenPurchaseModal } from "./TokenPurchaseModal";

function makePack(overrides: Partial<CreditPack> = {}): CreditPack {
  return {
    id: "pack-500",
    label: "Starter",
    credits: 500,
    bonus: 0,
    price_in_rupees: 1000,
    active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("TokenPurchaseModal", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn();
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("renders nothing when closed", () => {
    render(<TokenPurchaseModal isOpen={false} onClose={jest.fn()} />);

    expect(screen.queryByTestId("token-packs-list")).not.toBeInTheDocument();
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("fetches and renders the live pack catalog when opened", async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      json: async () => [
        makePack(),
        makePack({
          id: "pack-1000",
          label: "Popular",
          credits: 1000,
          bonus: 100,
          price_in_rupees: 2000,
        }),
      ],
    });

    render(<TokenPurchaseModal isOpen={true} onClose={jest.fn()} />);

    expect(await screen.findByTestId("pack-pack-500-buy")).toBeInTheDocument();
    expect(mockedFetch).toHaveBeenCalledWith("/api/subscription/credit-packs");
    expect(screen.getByText("500 credits")).toBeInTheDocument();
    expect(screen.getByText("1000 credits + 100 bonus (1100 total)")).toBeInTheDocument();
    expect(screen.getByTestId("pack-pack-1000-buy")).toBeInTheDocument();
  });

  it("shows a load-error message when the packs fetch fails", async () => {
    mockedFetch.mockResolvedValue({ ok: false });

    render(<TokenPurchaseModal isOpen={true} onClose={jest.fn()} />);

    expect(
      await screen.findByTestId("token-packs-load-error"),
    ).toBeInTheDocument();
  });

  it("shows an empty-state message when there are no active packs", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => [] });

    render(<TokenPurchaseModal isOpen={true} onClose={jest.fn()} />);

    expect(await screen.findByTestId("token-packs-empty")).toBeInTheDocument();
  });

  it("starts checkout via /api/payments/initiate and redirects to the returned URL on buy", async () => {
    mockedFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [makePack()],
      })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({ redirect_url: "/checkout/pay-1" }),
      });

    render(<TokenPurchaseModal isOpen={true} onClose={jest.fn()} />);

    fireEvent.click(await screen.findByTestId("pack-pack-500-buy"));

    await waitFor(() =>
      expect(routerPushMock).toHaveBeenCalledWith("/checkout/pay-1"),
    );

    expect(mockedFetch).toHaveBeenNthCalledWith(
      2,
      "/api/payments/initiate",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ kind: "credit_pack", reference_id: "pack-500" }),
      }),
    );
  });

  it("redirects to /signin when the buy request returns 401", async () => {
    mockedFetch
      .mockResolvedValueOnce({ ok: true, json: async () => [makePack()] })
      .mockResolvedValueOnce({ status: 401, ok: false, json: async () => ({}) });

    render(<TokenPurchaseModal isOpen={true} onClose={jest.fn()} />);

    fireEvent.click(await screen.findByTestId("pack-pack-500-buy"));

    await waitFor(() => expect(routerPushMock).toHaveBeenCalledWith("/signin"));
  });

  it("shows an inline error for a 422 (unknown pack) and does not navigate", async () => {
    mockedFetch
      .mockResolvedValueOnce({ ok: true, json: async () => [makePack()] })
      .mockResolvedValueOnce({
        status: 422,
        ok: false,
        json: async () => ({ error: "unknown_reference" }),
      });

    render(<TokenPurchaseModal isOpen={true} onClose={jest.fn()} />);

    fireEvent.click(await screen.findByTestId("pack-pack-500-buy"));

    expect(
      await screen.findByText(
        "That pack is not available. Please pick one of the listed packs.",
      ),
    ).toBeInTheDocument();
    expect(routerPushMock).not.toHaveBeenCalled();
  });

  it("shows an inline error when checkout cannot start and does not navigate", async () => {
    mockedFetch
      .mockResolvedValueOnce({ ok: true, json: async () => [makePack()] })
      .mockResolvedValueOnce({
        status: 500,
        ok: false,
        json: async () => ({ error: "initiate_failed" }),
      });

    render(<TokenPurchaseModal isOpen={true} onClose={jest.fn()} />);

    fireEvent.click(await screen.findByTestId("pack-pack-500-buy"));

    expect(
      await screen.findByText("Checkout could not start. Please try again."),
    ).toBeInTheDocument();
    expect(routerPushMock).not.toHaveBeenCalled();
  });

  it("resets buy state when closed", async () => {
    const onClose = jest.fn();
    mockedFetch
      .mockResolvedValueOnce({ ok: true, json: async () => [makePack()] })
      .mockResolvedValueOnce({
        status: 500,
        ok: false,
        json: async () => ({ error: "initiate_failed" }),
      });

    render(<TokenPurchaseModal isOpen={true} onClose={onClose} />);

    fireEvent.click(await screen.findByTestId("pack-pack-500-buy"));
    await screen.findByText("Checkout could not start. Please try again.");

    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
