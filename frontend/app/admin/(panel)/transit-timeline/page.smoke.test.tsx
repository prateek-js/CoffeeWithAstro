/**
 * @jest-environment jsdom
 */
/**
 * Smoke test pinning the current behaviour of the admin transit-timeline
 * pricing page before the admin UI cleanup. Asserts on test ids, ARIA
 * roles and the page title only, so a restyle that keeps behaviour must
 * keep it green.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import AdminTransitTimelineConfigPage from "./page";

const CONFIG = { price_in_rupees: 199, duration_days: 30 };

describe("AdminTransitTimelineConfigPage smoke", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn();
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("renders the title", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => CONFIG });

    render(<AdminTransitTimelineConfigPage />);

    expect(
      screen.getByRole("heading", { name: "Transit Timeline Pricing" }),
    ).toBeInTheDocument();
    expect(await screen.findByTestId("transit-timeline-price-input")).toBeInTheDocument();
  });

  it("renders the current config values from the admin endpoint", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => CONFIG });

    render(<AdminTransitTimelineConfigPage />);

    expect(await screen.findByTestId("transit-timeline-price-input")).toHaveValue(199);
    expect(screen.getByTestId("transit-timeline-duration-input")).toHaveValue(30);
    expect(screen.getByTestId("transit-timeline-save-button")).toBeEnabled();
    expect(screen.queryByTestId("transit-timeline-save-success")).not.toBeInTheDocument();
    expect(mockedFetch).toHaveBeenCalledWith("/api/admin/transit-timeline-config");
  });

  it("shows the loading state while the request is pending", () => {
    mockedFetch.mockReturnValue(new Promise(() => {}));

    render(<AdminTransitTimelineConfigPage />);

    expect(screen.getByText("Loading...")).toBeInTheDocument();
    expect(screen.queryByTestId("transit-timeline-price-input")).not.toBeInTheDocument();
  });

  it("shows the error state when the load responds with a failure", async () => {
    mockedFetch.mockResolvedValue({ ok: false });

    render(<AdminTransitTimelineConfigPage />);

    expect(await screen.findByText("Failed to load pricing config.")).toBeInTheDocument();
    expect(screen.queryByTestId("transit-timeline-price-input")).not.toBeInTheDocument();
  });

  it("shows the error state when the load request rejects", async () => {
    mockedFetch.mockRejectedValue(new Error("network down"));

    render(<AdminTransitTimelineConfigPage />);

    expect(await screen.findByText("Failed to load pricing config.")).toBeInTheDocument();
  });

  it("edits both fields, PATCHes them on save and shows the saved confirmation", async () => {
    mockedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ price_in_rupees: 249, duration_days: 60 }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => CONFIG });
    });

    render(<AdminTransitTimelineConfigPage />);

    fireEvent.change(await screen.findByTestId("transit-timeline-price-input"), {
      target: { value: "249" },
    });
    fireEvent.change(screen.getByTestId("transit-timeline-duration-input"), {
      target: { value: "60" },
    });
    fireEvent.click(screen.getByTestId("transit-timeline-save-button"));

    expect(await screen.findByTestId("transit-timeline-save-success")).toBeInTheDocument();
    expect(screen.getByTestId("transit-timeline-price-input")).toHaveValue(249);
    expect(screen.getByTestId("transit-timeline-duration-input")).toHaveValue(60);
    expect(mockedFetch).toHaveBeenCalledWith(
      "/api/admin/transit-timeline-config",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ price_in_rupees: 249, duration_days: 60 }),
      }),
    );
  });

  it("clears the saved confirmation when a value is edited again", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => CONFIG });

    render(<AdminTransitTimelineConfigPage />);

    await screen.findByTestId("transit-timeline-price-input");
    fireEvent.click(screen.getByTestId("transit-timeline-save-button"));
    await screen.findByTestId("transit-timeline-save-success");

    fireEvent.change(screen.getByTestId("transit-timeline-price-input"), {
      target: { value: "250" },
    });

    await waitFor(() =>
      expect(screen.queryByTestId("transit-timeline-save-success")).not.toBeInTheDocument(),
    );
  });

  it("shows the server's validation message when the save is rejected", async () => {
    mockedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        return Promise.resolve({
          ok: false,
          json: async () => ({ detail: [{ msg: "price must be non-negative" }] }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => CONFIG });
    });

    render(<AdminTransitTimelineConfigPage />);

    await screen.findByTestId("transit-timeline-price-input");
    fireEvent.click(screen.getByTestId("transit-timeline-save-button"));

    expect(await screen.findByText("price must be non-negative")).toBeInTheDocument();
    expect(screen.queryByTestId("transit-timeline-save-success")).not.toBeInTheDocument();
  });

  it("shows a generic error when the save request rejects", async () => {
    mockedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") return Promise.reject(new Error("network down"));
      return Promise.resolve({ ok: true, json: async () => CONFIG });
    });

    render(<AdminTransitTimelineConfigPage />);

    await screen.findByTestId("transit-timeline-price-input");
    fireEvent.click(screen.getByTestId("transit-timeline-save-button"));

    expect(await screen.findByText("Failed to save pricing config.")).toBeInTheDocument();
  });
});
