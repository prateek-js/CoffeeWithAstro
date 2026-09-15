/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { CreditPack } from "@/types/subscription";

import AdminCreditPacksPage from "./page";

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

describe("AdminCreditPacksPage", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn();
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("fetches and renders every pack (active or not) from the admin endpoint", async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      json: async () => [
        makePack(),
        makePack({ id: "pack-1000", label: "Popular", credits: 1000, bonus: 100 }),
        makePack({ id: "pack-legacy", label: "Legacy", active: false }),
      ],
    });

    render(<AdminCreditPacksPage />);

    expect(await screen.findByTestId("pack-active-toggle-pack-500")).toBeInTheDocument();
    expect(mockedFetch).toHaveBeenCalledWith("/api/admin/credit-packs");
    expect(screen.getByText("Starter")).toBeInTheDocument();
    expect(screen.getByText("Legacy")).toBeInTheDocument();
    expect(screen.getByTestId("pack-active-toggle-pack-500")).toBeChecked();
    expect(screen.getByTestId("pack-active-toggle-pack-legacy")).not.toBeChecked();
  });

  it("shows a load error when the admin fetch fails", async () => {
    mockedFetch.mockResolvedValue({ ok: false });

    render(<AdminCreditPacksPage />);

    expect(
      await screen.findByText("Failed to load credit packs."),
    ).toBeInTheDocument();
  });

  it("shows an empty state when no packs exist yet", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => [] });

    render(<AdminCreditPacksPage />);

    expect(await screen.findByText("No packs yet.")).toBeInTheDocument();
  });

  it("creates a new pack via POST and appends it to the list", async () => {
    mockedFetch
      .mockResolvedValueOnce({ ok: true, json: async () => [makePack()] })
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () =>
          makePack({ id: "pack-250", label: "Mini", credits: 250, price_in_rupees: 500 }),
      });

    render(<AdminCreditPacksPage />);

    fireEvent.click(await screen.findByTestId("add-pack-button"));

    fireEvent.change(screen.getByTestId("pack-id-input"), {
      target: { value: "pack-250" },
    });
    fireEvent.change(screen.getByTestId("pack-label-input"), {
      target: { value: "Mini" },
    });
    fireEvent.change(screen.getByTestId("pack-credits-input"), {
      target: { value: "250" },
    });
    fireEvent.change(screen.getByTestId("pack-price-input"), {
      target: { value: "500" },
    });

    fireEvent.click(screen.getByTestId("pack-submit"));

    await waitFor(() => expect(screen.getByText("Mini")).toBeInTheDocument());

    expect(mockedFetch).toHaveBeenNthCalledWith(
      2,
      "/api/admin/credit-packs",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          id: "pack-250",
          label: "Mini",
          credits: 250,
          bonus: 0,
          price_in_rupees: 500,
        }),
      }),
    );
  });

  it("shows the duplicate-id error when creation returns 409", async () => {
    mockedFetch
      .mockResolvedValueOnce({ ok: true, json: async () => [makePack()] })
      .mockResolvedValueOnce({ ok: false, status: 409, json: async () => ({}) });

    render(<AdminCreditPacksPage />);

    fireEvent.click(await screen.findByTestId("add-pack-button"));

    fireEvent.change(screen.getByTestId("pack-id-input"), {
      target: { value: "pack-500" },
    });
    fireEvent.change(screen.getByTestId("pack-label-input"), {
      target: { value: "Dup" },
    });
    fireEvent.change(screen.getByTestId("pack-credits-input"), {
      target: { value: "100" },
    });
    fireEvent.change(screen.getByTestId("pack-price-input"), {
      target: { value: "200" },
    });

    fireEvent.click(screen.getByTestId("pack-submit"));

    expect(
      await screen.findByText("That pack id is already taken."),
    ).toBeInTheDocument();
  });

  it("toggles a pack's active state via PATCH and applies the response", async () => {
    mockedFetch
      .mockResolvedValueOnce({ ok: true, json: async () => [makePack()] })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => [makePack({ active: false })][0],
      });

    render(<AdminCreditPacksPage />);

    const toggle = await screen.findByTestId("pack-active-toggle-pack-500");
    expect(toggle).toBeChecked();

    fireEvent.click(toggle);

    await waitFor(() => {
      expect(screen.getByTestId("pack-active-toggle-pack-500")).not.toBeChecked();
    });

    expect(mockedFetch).toHaveBeenNthCalledWith(
      2,
      "/api/admin/credit-packs/pack-500",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ active: false }),
      }),
    );
  });
});
