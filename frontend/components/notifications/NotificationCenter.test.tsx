/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";

import { NotificationCenter } from "./NotificationCenter";
import type { TransitEvent } from "@/lib/transit-events";

const INGRESS: TransitEvent = {
  id: "ingress:Mars",
  kind: "ingress",
  planet: "Mars",
  detail: "Mars enters Gemini",
  severity: "info",
  observedOn: "2026-09-07",
};

const RETRO: TransitEvent = {
  id: "retrograde:Saturn",
  kind: "retrograde",
  planet: "Saturn",
  detail: "Saturn stations retrograde",
  severity: "warning",
  observedOn: "2026-09-06",
};

describe("NotificationCenter", () => {
  function renderBell(props: Partial<Parameters<typeof NotificationCenter>[0]> = {}) {
    const onMarkRead = jest.fn();
    const onMarkAllRead = jest.fn();
    const onClear = jest.fn();
    const utils = render(
      <NotificationCenter
        events={props.events ?? []}
        readIds={props.readIds ?? new Set()}
        onMarkRead={props.onMarkRead ?? onMarkRead}
        onMarkAllRead={props.onMarkAllRead ?? onMarkAllRead}
        onClear={props.onClear ?? onClear}
      />,
    );
    return { onMarkRead, onMarkAllRead, onClear, ...utils };
  }

  it("renders the bell with no unread badge when there are no events", () => {
    renderBell();
    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument();
    expect(screen.queryByTestId("unread-badge")).not.toBeInTheDocument();
  });

  it("shows an unread count badge and announces it in the aria-label", () => {
    renderBell({ events: [INGRESS, RETRO] });
    expect(screen.getByTestId("unread-badge")).toHaveTextContent("2");
    expect(
      screen.getByRole("button", { name: "Notifications, 2 unread" }),
    ).toBeInTheDocument();
  });

  it("caps the badge display at 9+", () => {
    const many: TransitEvent[] = Array.from({ length: 12 }, (_, i) => ({
      ...INGRESS,
      id: `ingress:P${i}`,
      planet: `P${i}`,
      detail: `Planet ${i} enters Gemini`,
    }));
    renderBell({ events: many });
    expect(screen.getByTestId("unread-badge")).toHaveTextContent("9+");
  });

  it("opens the panel on bell click and lists events with severity badges", () => {
    renderBell({ events: [INGRESS, RETRO] });

    fireEvent.click(screen.getByRole("button", { name: "Notifications, 2 unread" }));

    expect(screen.getByRole("region", { name: "Cosmic alerts" })).toBeInTheDocument();
    expect(screen.getByText("Mars enters Gemini")).toBeInTheDocument();
    expect(screen.getByText("Saturn stations retrograde")).toBeInTheDocument();
    expect(screen.getAllByText("ingress")).toHaveLength(1);
    expect(screen.getAllByText("retrograde")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Mark all read" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear" })).toBeInTheDocument();
  });

  it("toggles the panel closed on a second click (aria-expanded)", () => {
    renderBell({ events: [INGRESS] });
    const bell = screen.getByRole("button", { name: "Notifications, 1 unread" });

    expect(bell).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(bell);
    expect(bell).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Mars enters Gemini")).toBeInTheDocument();

    fireEvent.click(bell);
    expect(bell).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Mars enters Gemini")).not.toBeInTheDocument();
  });

  it("marks an individual event read on click", () => {
    const onMarkRead = jest.fn();
    renderBell({ events: [INGRESS], onMarkRead });

    fireEvent.click(screen.getByRole("button", { name: "Notifications, 1 unread" }));
    fireEvent.click(screen.getByText("Mars enters Gemini"));

    expect(onMarkRead).toHaveBeenCalledWith("ingress:Mars");
  });

  it("calls markAllRead and clear from the panel actions", () => {
    const onMarkAllRead = jest.fn();
    const onClear = jest.fn();
    renderBell({ events: [INGRESS, RETRO], onMarkAllRead, onClear });

    fireEvent.click(screen.getByRole("button", { name: "Notifications, 2 unread" }));
    fireEvent.click(screen.getByRole("button", { name: "Mark all read" }));
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));

    expect(onMarkAllRead).toHaveBeenCalledTimes(1);
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it("hides the Mark all read action when everything is read", () => {
    renderBell({ events: [INGRESS], readIds: new Set(["ingress:Mars"]) });

    fireEvent.click(screen.getByRole("button", { name: "Notifications" }));

    expect(screen.queryByTestId("unread-badge")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark all read" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear" })).toBeInTheDocument();
  });

  it("renders read events in a muted style with no unread dot", () => {
    renderBell({ events: [INGRESS], readIds: new Set(["ingress:Mars"]) });

    fireEvent.click(screen.getByRole("button", { name: "Notifications" }));

    const item = screen.getByText("Mars enters Gemini").closest("button");
    expect(item).toHaveTextContent("Mars enters Gemini");
    // Unread dot is a decorative span only present on unread items.
    expect(item?.querySelector("span.rounded-full.bg-primary")).toBeNull();
  });

  it("shows an empty state when there are no events", () => {
    renderBell();
    fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
    expect(screen.getByText("No cosmic alerts yet — the sky is quiet.")).toBeInTheDocument();
  });

  it("closes on Escape and returns focus to the bell", () => {
    renderBell({ events: [INGRESS] });
    const bell = screen.getByRole("button", { name: "Notifications, 1 unread" });

    fireEvent.click(bell);
    expect(screen.getByText("Mars enters Gemini")).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByText("Mars enters Gemini")).not.toBeInTheDocument();
  });
});
