/**
 * @jest-environment jsdom
 *
 * Unit tests for `ThemeSwitcher` (plan.md Task 25). Renders it inside a
 * real `ThemeProvider` (rather than mocking `useTheme`) so these tests also
 * exercise the actual optimistic-update + persistence wiring described in
 * both components' docstrings, not just a stubbed-out contract.
 */
import "@testing-library/jest-dom";
import { act, render, screen, waitFor } from "@testing-library/react";

const useSessionMock = jest.fn();

jest.mock("next-auth/react", () => ({
  useSession: () => useSessionMock(),
}));

import { ThemeProvider } from "@/lib/theme-provider";

import { ThemeSwitcher } from "./ThemeSwitcher";

function renderSwitcher() {
  return render(
    <ThemeProvider initialTheme={null}>
      <ThemeSwitcher />
    </ThemeProvider>,
  );
}

describe("ThemeSwitcher", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.localStorage.clear();
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
  });

  it("renders a button for all 4 themes", () => {
    useSessionMock.mockReturnValue({ status: "unauthenticated" });
    renderSwitcher();

    expect(screen.getByRole("button", { name: "Cosmic Dark" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Roasted Mocha" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Paper Blueprint" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Starlight Light" })).toBeInTheDocument();
  });

  it("for an authenticated caller: selecting a theme applies it immediately and calls the preference API with the correct payload", async () => {
    useSessionMock.mockReturnValue({ status: "authenticated" });
    renderSwitcher();

    const button = screen.getByRole("button", { name: "Paper Blueprint" });
    await act(async () => {
      button.click();
    });

    // Optimistic UI update — the selected theme is marked pressed
    // immediately, without waiting on the fetch below.
    expect(button).toHaveAttribute("aria-pressed", "true");

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/preferences/theme",
        expect.objectContaining({
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ theme: "paper-blueprint" }),
        }),
      );
    });
  });

  it("for an unauthenticated visitor: selecting a theme applies it and persists to localStorage, without calling the preference API", async () => {
    useSessionMock.mockReturnValue({ status: "unauthenticated" });
    renderSwitcher();

    const button = screen.getByRole("button", { name: "Roasted Mocha" });
    await act(async () => {
      button.click();
    });

    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(global.fetch).not.toHaveBeenCalled();

    await waitFor(() => {
      expect(window.localStorage.getItem("coffeewithastro:theme")).toBe("roasted-mocha");
    });
  });

  it("for an authenticated caller: reverts the optimistic update when the PATCH response is not ok (e.g. a 401 from session expiry mid-session)", async () => {
    useSessionMock.mockReturnValue({ status: "authenticated" });

    // Deferred manually (rather than `mockResolvedValue`) so the test can
    // assert on the optimistic, pre-network-completion state before
    // resolving the response and asserting the rollback.
    let resolveFetch: (value: { ok: boolean; status: number }) => void;
    global.fetch = jest.fn().mockReturnValue(
      new Promise((resolve) => {
        resolveFetch = resolve;
      }),
    );
    const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    renderSwitcher();

    // Default theme (no stored/initial preference) is "starlight-light" —
    // see design-tokens.ts's DEFAULT_THEME_NAME.
    const defaultButton = screen.getByRole("button", { name: "Starlight Light" });
    const nextButton = screen.getByRole("button", { name: "Paper Blueprint" });
    expect(defaultButton).toHaveAttribute("aria-pressed", "true");

    act(() => {
      nextButton.click();
    });

    // Optimistic UI update happens immediately, before the fetch resolves.
    expect(nextButton).toHaveAttribute("aria-pressed", "true");
    expect(defaultButton).toHaveAttribute("aria-pressed", "false");

    await act(async () => {
      resolveFetch({ ok: false, status: 401 });
    });

    // Once the non-2xx response resolves, the switch is rolled back.
    expect(defaultButton).toHaveAttribute("aria-pressed", "true");
    expect(nextButton).toHaveAttribute("aria-pressed", "false");
    expect(document.documentElement.getAttribute("data-theme")).toBe("starlight-light");
    expect(consoleErrorSpy).toHaveBeenCalled();

    consoleErrorSpy.mockRestore();
  });

  it("applies the data-theme attribute to <html> when a theme is selected", async () => {
    useSessionMock.mockReturnValue({ status: "unauthenticated" });
    renderSwitcher();

    await act(async () => {
      screen.getByRole("button", { name: "Starlight Light" }).click();
    });

    await waitFor(() => {
      expect(document.documentElement.getAttribute("data-theme")).toBe("starlight-light");
    });
  });
});
