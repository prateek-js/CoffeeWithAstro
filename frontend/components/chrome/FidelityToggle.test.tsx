/**
 * @jest-environment jsdom
 *
 * Unit tests for `FidelityToggle` and `SpecInspectorOverlay` (plan.md
 * Task 37). Core acceptance criterion: both admin-gated chrome components
 * render NOTHING for a non-admin (or unauthenticated/loading) session and
 * DO render for an ADMIN session — the gate is a genuine early return,
 * not visual hiding.
 */
import "@testing-library/jest-dom";
import { act, render, screen } from "@testing-library/react";

const useSessionMock = jest.fn();

jest.mock("next-auth/react", () => ({
  useSession: () => useSessionMock(),
}));

import { FidelityProvider } from "@/lib/fidelity-provider";

import { FidelityToggle } from "./FidelityToggle";
import { SpecInspectorOverlay } from "./SpecInspectorOverlay";

function renderToggle() {
  return render(
    <FidelityProvider>
      <FidelityToggle />
    </FidelityProvider>,
  );
}

function renderOverlay() {
  return render(
    <FidelityProvider>
      <SpecInspectorOverlay />
    </FidelityProvider>,
  );
}

describe("FidelityToggle admin gating", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.documentElement.removeAttribute("data-fidelity");
  });

  it("does not render for a non-admin authenticated session", () => {
    useSessionMock.mockReturnValue({
      status: "authenticated",
      data: { user: { id: "u1", role: "USER" } },
    });
    renderToggle();

    expect(screen.queryByRole("group", { name: "Fidelity mode" })).not.toBeInTheDocument();
  });

  it("does not render while the session is loading", () => {
    useSessionMock.mockReturnValue({ status: "loading", data: null });
    renderToggle();

    expect(screen.queryByRole("group", { name: "Fidelity mode" })).not.toBeInTheDocument();
  });

  it("does not render for an unauthenticated visitor", () => {
    useSessionMock.mockReturnValue({ status: "unauthenticated", data: null });
    renderToggle();

    expect(screen.queryByRole("group", { name: "Fidelity mode" })).not.toBeInTheDocument();
  });

  it("renders the 3 fidelity levels for an ADMIN session", () => {
    useSessionMock.mockReturnValue({
      status: "authenticated",
      data: { user: { id: "a1", role: "ADMIN" } },
    });
    renderToggle();

    expect(screen.getByRole("group", { name: "Fidelity mode" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lo-Fi" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mid-Fi" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hi-Fi" })).toBeInTheDocument();
  });

  it("applies the selected fidelity to the data-fidelity attribute on <html>", async () => {
    useSessionMock.mockReturnValue({
      status: "authenticated",
      data: { user: { id: "a1", role: "ADMIN" } },
    });
    renderToggle();

    await act(async () => {
      screen.getByRole("button", { name: "Lo-Fi" }).click();
    });

    expect(document.documentElement.getAttribute("data-fidelity")).toBe("lo-fi");
  });
});

describe("SpecInspectorOverlay admin gating", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("does not render (and mounts no arm toggle) for a non-admin authenticated session", () => {
    useSessionMock.mockReturnValue({
      status: "authenticated",
      data: { user: { id: "u1", role: "USER" } },
    });
    renderOverlay();

    expect(screen.queryByTestId("spec-inspector-arm")).not.toBeInTheDocument();
    expect(screen.queryByTestId("spec-inspector-banner")).not.toBeInTheDocument();
    expect(screen.queryByTestId("spec-inspector-panel")).not.toBeInTheDocument();
  });

  it("does not render while the session is loading", () => {
    useSessionMock.mockReturnValue({ status: "loading", data: null });
    renderOverlay();

    expect(screen.queryByTestId("spec-inspector-arm")).not.toBeInTheDocument();
  });

  it("renders the arm toggle for an ADMIN session", () => {
    useSessionMock.mockReturnValue({
      status: "authenticated",
      data: { user: { id: "a1", role: "ADMIN" } },
    });
    renderOverlay();

    expect(screen.getByTestId("spec-inspector-arm")).toBeInTheDocument();
  });

  it("shows the catalog entry for a clicked annotated component without navigating away", async () => {
    useSessionMock.mockReturnValue({
      status: "authenticated",
      data: { user: { id: "a1", role: "ADMIN" } },
    });
    renderOverlay();

    // Arm the inspector.
    await act(async () => {
      screen.getByTestId("spec-inspector-arm").click();
    });
    expect(screen.getByTestId("spec-inspector-banner")).toBeInTheDocument();

    // Click an annotated element (a descendant of the annotated root).
    const annotated = document.createElement("div");
    annotated.setAttribute("data-spec-id", "daily-brew");
    annotated.innerHTML = "<span>click me</span>";
    document.body.appendChild(annotated);
    await act(async () => {
      annotated.querySelector("span")!.click();
    });

    expect(screen.getByTestId("spec-inspector-panel")).toBeInTheDocument();
    expect(screen.getByText("Daily Brew")).toBeInTheDocument();
    expect(screen.getByText(/daily-brew\/\[kundliId\]/)).toBeInTheDocument();

    annotated.remove();
  });
});
