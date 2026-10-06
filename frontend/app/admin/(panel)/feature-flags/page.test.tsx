/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import AdminFeatureFlagsPage from "./page";

const fetchMock = jest.fn();

const ALL_MODES = ["FREE", "PREMIUM", "DISABLED", "HIDDEN"];
const flag = (over: Record<string, unknown> = {}) => ({
  key: "navatara_report",
  label: "Navatara Chakra report",
  description: "The Navatara tab.",
  group: "Chart views",
  platforms: ["web", "mobile"],
  note: null,
  allowedModes: ALL_MODES,
  defaultMode: "FREE",
  mode: "FREE",
  overridden: false,
  updatedAt: null,
  ...over,
});
const list = (...flags: Record<string, unknown>[]) => ({ flags, groups: ["Chart views", "Features"] });
const json = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body });

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock as unknown as typeof fetch;
});

describe("AdminFeatureFlagsPage", () => {
  it("lists flags with their mode and default marker", async () => {
    fetchMock.mockReturnValue(json(list(flag())));
    render(<AdminFeatureFlagsPage />);

    const select = (await screen.findByTestId("feature-flag-mode-navatara_report")) as HTMLSelectElement;
    expect(select.value).toBe("FREE");
    expect(screen.getByText("Navatara Chakra report")).toBeInTheDocument();
    expect(screen.getByText("navatara_report")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Free (default)" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Hidden" })).toBeInTheDocument();
    expect(screen.queryByTestId("feature-flag-reset-navatara_report")).not.toBeInTheDocument();
    expect(screen.queryByTestId("feature-flag-platform-navatara_report")).not.toBeInTheDocument();
  });

  it("groups flags under their headings and skips empty groups' rows", async () => {
    fetchMock.mockReturnValue(
      json(
        list(
          flag(),
          flag({ key: "dream_oracle", label: "Dream Oracle", group: "Features" }),
          flag({ key: "coffee_reader", label: "Coffee Cup Reader", group: "Features" }),
        ),
      ),
    );
    render(<AdminFeatureFlagsPage />);

    await screen.findByTestId("feature-flag-dream_oracle");
    const chartViews = within(screen.getByRole("region", { name: "Chart views" }));
    const features = within(screen.getByRole("region", { name: "Features" }));
    expect(chartViews.getByText("Navatara Chakra report")).toBeInTheDocument();
    expect(chartViews.queryByText("Dream Oracle")).not.toBeInTheDocument();
    expect(features.getByText("Dream Oracle")).toBeInTheDocument();
    expect(features.getByText("Coffee Cup Reader")).toBeInTheDocument();
  });

  it("badges single-platform features and shows a flag's note", async () => {
    fetchMock.mockReturnValue(
      json(
        list(
          flag({ key: "moon_transit", label: "Moon transit chart", platforms: ["web"] }),
          flag({ key: "ai_assistant", label: "AI Assistant", group: "Features", platforms: ["mobile"] }),
          flag({ key: "three_d_chart", label: "3D celestial chart", note: "Has its own purchase rules." }),
        ),
      ),
    );
    render(<AdminFeatureFlagsPage />);

    expect(await screen.findByTestId("feature-flag-platform-moon_transit")).toHaveTextContent("Web only");
    expect(screen.getByTestId("feature-flag-platform-ai_assistant")).toHaveTextContent("Mobile only");
    expect(screen.getByText("Has its own purchase rules.")).toBeInTheDocument();
  });

  it("only offers the modes a flag allows", async () => {
    fetchMock.mockReturnValue(
      json(list(flag({ key: "three_d_chart", label: "3D celestial chart", allowedModes: ["FREE", "DISABLED", "HIDDEN"] }))),
    );
    render(<AdminFeatureFlagsPage />);

    const select = await screen.findByTestId("feature-flag-mode-three_d_chart");
    const offered = within(select).getAllByRole("option").map((option) => option.textContent);
    expect(offered).toEqual(["Free (default)", "Disabled", "Hidden"]);
    expect(within(select).queryByRole("option", { name: "Premium" })).not.toBeInTheDocument();
  });

  it("saves immediately on change and shows what the server stored", async () => {
    fetchMock
      .mockReturnValueOnce(json(list(flag())))
      .mockReturnValueOnce(json(list(flag({ mode: "PREMIUM", overridden: true }))));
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
      .mockReturnValueOnce(json(list(flag({ mode: "HIDDEN", overridden: true }))))
      .mockReturnValueOnce(json(list(flag())));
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
      .mockReturnValueOnce(json(list(flag())))
      .mockReturnValueOnce(json({ error: "validation_error", fields: { mode: "Bad mode." } }, 422));
    render(<AdminFeatureFlagsPage />);

    fireEvent.change(await screen.findByTestId("feature-flag-mode-navatara_report"), { target: { value: "HIDDEN" } });

    expect(await screen.findByText("Bad mode.")).toBeInTheDocument();
    expect((screen.getByTestId("feature-flag-mode-navatara_report") as HTMLSelectElement).value).toBe("FREE");
    expect(screen.queryByTestId("feature-flag-saved-navatara_report")).not.toBeInTheDocument();
  });

  it("shows a generic error when the save request throws", async () => {
    fetchMock.mockReturnValueOnce(json(list(flag()))).mockRejectedValueOnce(new Error("offline"));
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
    fetchMock.mockReturnValue(json({ flags: [], groups: ["Chart views", "Features"] }));
    render(<AdminFeatureFlagsPage />);
    expect(await screen.findByText("No feature flags are registered.")).toBeInTheDocument();
  });
});
