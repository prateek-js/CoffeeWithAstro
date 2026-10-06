/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import AdminFeatureFlagsPage from "./page";

const fetchMock = jest.fn();

const flag = (over: Record<string, unknown> = {}) => ({
  key: "navatara_report",
  label: "Navatara Chakra report",
  description: "The Navatara tab.",
  defaultMode: "FREE",
  mode: "FREE",
  overridden: false,
  updatedAt: null,
  ...over,
});
const json = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body });

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock as unknown as typeof fetch;
});

describe("AdminFeatureFlagsPage", () => {
  it("lists flags with their mode and default marker", async () => {
    fetchMock.mockReturnValue(json({ flags: [flag()] }));
    render(<AdminFeatureFlagsPage />);

    const select = (await screen.findByTestId("feature-flag-mode-navatara_report")) as HTMLSelectElement;
    expect(select.value).toBe("FREE");
    expect(screen.getByText("Navatara Chakra report")).toBeInTheDocument();
    expect(screen.getByText("navatara_report")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Free (default)" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Hidden" })).toBeInTheDocument();
    expect(screen.queryByTestId("feature-flag-reset-navatara_report")).not.toBeInTheDocument();
  });

  it("saves immediately on change and shows what the server stored", async () => {
    fetchMock
      .mockReturnValueOnce(json({ flags: [flag()] }))
      .mockReturnValueOnce(json({ flags: [flag({ mode: "PREMIUM", overridden: true })] }));
    render(<AdminFeatureFlagsPage />);

    fireEvent.change(await screen.findByTestId("feature-flag-mode-navatara_report"), { target: { value: "PREMIUM" } });

    await screen.findByTestId("feature-flag-saved-navatara_report");
    expect(fetchMock).toHaveBeenLastCalledWith("/api/admin/feature-flags", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: "navatara_report", mode: "PREMIUM" }),
    });
    expect((screen.getByTestId("feature-flag-mode-navatara_report") as HTMLSelectElement).value).toBe("PREMIUM");
    expect(screen.getByTestId("feature-flag-reset-navatara_report")).toBeInTheDocument();
    expect(screen.getByText(/upgrade prompt/i)).toBeInTheDocument();
  });

  it("resets an override to the default", async () => {
    fetchMock
      .mockReturnValueOnce(json({ flags: [flag({ mode: "HIDDEN", overridden: true })] }))
      .mockReturnValueOnce(json({ flags: [flag()] }));
    render(<AdminFeatureFlagsPage />);

    fireEvent.click(await screen.findByTestId("feature-flag-reset-navatara_report"));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenLastCalledWith(
        "/api/admin/feature-flags",
        expect.objectContaining({ body: JSON.stringify({ key: "navatara_report", mode: null }) }),
      ),
    );
    await waitFor(() =>
      expect((screen.getByTestId("feature-flag-mode-navatara_report") as HTMLSelectElement).value).toBe("FREE"),
    );
    expect(screen.queryByTestId("feature-flag-reset-navatara_report")).not.toBeInTheDocument();
  });

  it("shows the server's validation message and keeps the stored mode", async () => {
    fetchMock
      .mockReturnValueOnce(json({ flags: [flag()] }))
      .mockReturnValueOnce(json({ error: "validation_error", fields: { mode: "Bad mode." } }, 422));
    render(<AdminFeatureFlagsPage />);

    fireEvent.change(await screen.findByTestId("feature-flag-mode-navatara_report"), { target: { value: "HIDDEN" } });

    expect(await screen.findByText("Bad mode.")).toBeInTheDocument();
    expect((screen.getByTestId("feature-flag-mode-navatara_report") as HTMLSelectElement).value).toBe("FREE");
    expect(screen.queryByTestId("feature-flag-saved-navatara_report")).not.toBeInTheDocument();
  });

  it("shows a generic error when the save request throws", async () => {
    fetchMock.mockReturnValueOnce(json({ flags: [flag()] })).mockRejectedValueOnce(new Error("offline"));
    render(<AdminFeatureFlagsPage />);

    fireEvent.change(await screen.findByTestId("feature-flag-mode-navatara_report"), { target: { value: "HIDDEN" } });
    expect(await screen.findByText("Failed to save.")).toBeInTheDocument();
  });

  it("shows an error when the list cannot be loaded", async () => {
    fetchMock.mockReturnValue(json({}, 500));
    render(<AdminFeatureFlagsPage />);
    expect(await screen.findByText("Failed to load feature flags.")).toBeInTheDocument();
  });

  it("shows an error when loading throws", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    render(<AdminFeatureFlagsPage />);
    expect(await screen.findByText("Failed to load feature flags.")).toBeInTheDocument();
  });

  it("says so when no flags are registered", async () => {
    fetchMock.mockReturnValue(json({ flags: [] }));
    render(<AdminFeatureFlagsPage />);
    expect(await screen.findByText("No feature flags are registered.")).toBeInTheDocument();
  });
});
