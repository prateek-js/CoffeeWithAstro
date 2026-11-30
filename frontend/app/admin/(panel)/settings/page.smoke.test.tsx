/**
 * @jest-environment jsdom
 */
/**
 * Smoke test pinning the current behaviour of the admin settings page
 * before the admin UI cleanup. Asserts on test ids, ARIA roles and the
 * page title only, so a restyle that keeps behaviour must keep it green.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import AdminSettingsPage from "./page";

describe("AdminSettingsPage smoke", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn();
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("renders the title", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => ({ maxFreeKundlis: 3 }) });

    render(<AdminSettingsPage />);

    expect(screen.getByRole("heading", { name: "Settings" })).toBeInTheDocument();
    expect(await screen.findByTestId("max-free-kundlis-input")).toBeInTheDocument();
  });

  it("renders the current setting value from the admin endpoint", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => ({ maxFreeKundlis: 3 }) });

    render(<AdminSettingsPage />);

    expect(await screen.findByTestId("max-free-kundlis-input")).toHaveValue(3);
    expect(screen.getByTestId("settings-save-button")).toBeEnabled();
    expect(screen.queryByTestId("settings-save-success")).not.toBeInTheDocument();
    expect(mockedFetch).toHaveBeenCalledWith("/api/admin/settings");
  });

  it("shows the loading state while the request is pending", () => {
    mockedFetch.mockReturnValue(new Promise(() => {}));

    render(<AdminSettingsPage />);

    expect(screen.getByText("Loading...")).toBeInTheDocument();
    expect(screen.queryByTestId("max-free-kundlis-input")).not.toBeInTheDocument();
  });

  it("shows the error state when the load responds with a failure", async () => {
    mockedFetch.mockResolvedValue({ ok: false });

    render(<AdminSettingsPage />);

    expect(await screen.findByText("Failed to load settings.")).toBeInTheDocument();
    expect(screen.queryByTestId("max-free-kundlis-input")).not.toBeInTheDocument();
  });

  it("shows the error state when the load request rejects", async () => {
    mockedFetch.mockRejectedValue(new Error("network down"));

    render(<AdminSettingsPage />);

    expect(await screen.findByText("Failed to load settings.")).toBeInTheDocument();
  });

  it("edits the value, PATCHes it on save and shows the saved confirmation", async () => {
    mockedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        return Promise.resolve({ ok: true, json: async () => ({ maxFreeKundlis: 5 }) });
      }
      return Promise.resolve({ ok: true, json: async () => ({ maxFreeKundlis: 3 }) });
    });

    render(<AdminSettingsPage />);

    const input = await screen.findByTestId("max-free-kundlis-input");
    fireEvent.change(input, { target: { value: "5" } });
    expect(input).toHaveValue(5);
    fireEvent.click(screen.getByTestId("settings-save-button"));

    expect(await screen.findByTestId("settings-save-success")).toBeInTheDocument();
    expect(mockedFetch).toHaveBeenCalledWith(
      "/api/admin/settings",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ maxFreeKundlis: 5 }),
      }),
    );
  });

  it("clears the saved confirmation when the value is edited again", async () => {
    mockedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        return Promise.resolve({ ok: true, json: async () => ({ maxFreeKundlis: 5 }) });
      }
      return Promise.resolve({ ok: true, json: async () => ({ maxFreeKundlis: 3 }) });
    });

    render(<AdminSettingsPage />);

    fireEvent.change(await screen.findByTestId("max-free-kundlis-input"), {
      target: { value: "5" },
    });
    fireEvent.click(screen.getByTestId("settings-save-button"));
    await screen.findByTestId("settings-save-success");

    fireEvent.change(screen.getByTestId("max-free-kundlis-input"), { target: { value: "6" } });

    await waitFor(() =>
      expect(screen.queryByTestId("settings-save-success")).not.toBeInTheDocument(),
    );
  });

  it("shows the server's field error when the save is rejected", async () => {
    mockedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        return Promise.resolve({
          ok: false,
          json: async () => ({ fields: { maxFreeKundlis: "Must be between 1 and 1000." } }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ maxFreeKundlis: 3 }) });
    });

    render(<AdminSettingsPage />);

    await screen.findByTestId("max-free-kundlis-input");
    fireEvent.click(screen.getByTestId("settings-save-button"));

    expect(await screen.findByText("Must be between 1 and 1000.")).toBeInTheDocument();
    expect(screen.queryByTestId("settings-save-success")).not.toBeInTheDocument();
  });

  it("shows a generic error when the save request rejects", async () => {
    mockedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") return Promise.reject(new Error("network down"));
      return Promise.resolve({ ok: true, json: async () => ({ maxFreeKundlis: 3 }) });
    });

    render(<AdminSettingsPage />);

    await screen.findByTestId("max-free-kundlis-input");
    fireEvent.click(screen.getByTestId("settings-save-button"));

    expect(await screen.findByText("Failed to save settings.")).toBeInTheDocument();
  });
});
