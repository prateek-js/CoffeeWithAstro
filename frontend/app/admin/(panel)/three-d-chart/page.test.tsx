/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import AdminThreeDChartConfigPage from "./page";

function makeConfig(overrides: Partial<{ price_in_rupees: number; duration_days: number }> = {}) {
  return {
    id: "singleton",
    price_in_rupees: 499,
    duration_days: 180,
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("AdminThreeDChartConfigPage", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn();
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("fetches and renders the singleton config", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => makeConfig() });

    render(<AdminThreeDChartConfigPage />);

    expect(mockedFetch).toHaveBeenCalledWith("/api/admin/three-d-chart-config");
    expect(await screen.findByTestId("three-d-chart-price-input")).toHaveValue(499);
    expect(screen.getByTestId("three-d-chart-duration-input")).toHaveValue(180);
  });

  it("shows a load error when the admin fetch fails", async () => {
    mockedFetch.mockResolvedValue({ ok: false });

    render(<AdminThreeDChartConfigPage />);

    expect(
      await screen.findByText("Failed to load pricing config."),
    ).toBeInTheDocument();
  });

  it("saves updated price/duration via PATCH and applies the response", async () => {
    mockedFetch
      .mockResolvedValueOnce({ ok: true, json: async () => makeConfig() })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => makeConfig({ price_in_rupees: 599, duration_days: 90 }),
      });

    render(<AdminThreeDChartConfigPage />);

    await screen.findByTestId("three-d-chart-price-input");

    fireEvent.change(screen.getByTestId("three-d-chart-price-input"), {
      target: { value: "599" },
    });
    fireEvent.change(screen.getByTestId("three-d-chart-duration-input"), {
      target: { value: "90" },
    });

    fireEvent.click(screen.getByTestId("three-d-chart-save-button"));

    await waitFor(() =>
      expect(screen.getByTestId("three-d-chart-save-success")).toBeInTheDocument(),
    );

    expect(mockedFetch).toHaveBeenNthCalledWith(
      2,
      "/api/admin/three-d-chart-config",
      expect.objectContaining({
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ price_in_rupees: 599, duration_days: 90 }),
      }),
    );
    expect(screen.getByTestId("three-d-chart-price-input")).toHaveValue(599);
    expect(screen.getByTestId("three-d-chart-duration-input")).toHaveValue(90);
  });

  it("shows the upstream validation error message when saving fails", async () => {
    mockedFetch
      .mockResolvedValueOnce({ ok: true, json: async () => makeConfig() })
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({ detail: [{ msg: "price_in_rupees must be >= 0" }] }),
      });

    render(<AdminThreeDChartConfigPage />);

    await screen.findByTestId("three-d-chart-price-input");
    fireEvent.click(screen.getByTestId("three-d-chart-save-button"));

    expect(
      await screen.findByText("price_in_rupees must be >= 0"),
    ).toBeInTheDocument();
  });
});
