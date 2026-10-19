import { fireEvent, render } from "@testing-library/react-native";

import type { TransitEvent } from "@/lib/transit-events";

import { NotificationListNative } from "../NotificationListNative";

const mockAlerts = {
  events: [] as TransitEvent[],
  readIds: new Set<string>(),
  unreadCount: 0,
  markRead: jest.fn(),
  markAllRead: jest.fn(),
  clearAll: jest.fn(),
};
jest.mock("@/lib/transit-alerts", () => ({ useTransitAlerts: () => mockAlerts }));

const events: TransitEvent[] = [
  { id: "ingress:Mars", kind: "ingress", planet: "Mars", detail: "Mars enters Leo", severity: "info", observedOn: "2026-10-19" },
  { id: "retrograde:Saturn", kind: "retrograde", planet: "Saturn", detail: "Saturn stations retrograde", severity: "warning", observedOn: "2026-10-20" },
];

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(mockAlerts, { events, readIds: new Set<string>(["ingress:Mars"]), unreadCount: 1 });
});

describe("NotificationListNative", () => {
  it("shows the quiet-sky empty state with no actions", () => {
    mockAlerts.events = [];
    mockAlerts.unreadCount = 0;
    const { getByTestId, queryByTestId } = render(<NotificationListNative />);
    expect(getByTestId("notifications-empty")).toHaveTextContent(/No cosmic alerts yet/);
    expect(queryByTestId("notifications-clear")).toBeNull();
  });

  it("lists events with kind, date and an unread dot only on unread ones", () => {
    const { getByText, getByTestId, queryByTestId } = render(<NotificationListNative />);
    expect(getByText("Mars enters Leo")).toBeTruthy();
    expect(getByText("Saturn stations retrograde")).toBeTruthy();
    expect(getByText("retrograde")).toBeTruthy();
    expect(getByText("Oct 20")).toBeTruthy();
    expect(getByTestId("notification-unread-retrograde:Saturn")).toBeTruthy();
    expect(queryByTestId("notification-unread-ingress:Mars")).toBeNull();
  });

  it("marks an event read when tapped", () => {
    const { getByTestId } = render(<NotificationListNative />);
    fireEvent.press(getByTestId("notification-retrograde:Saturn"));
    expect(mockAlerts.markRead).toHaveBeenCalledWith("retrograde:Saturn");
  });

  it("offers mark-all-read only while something is unread, and clear always", () => {
    const { getByTestId, queryByTestId, rerender } = render(<NotificationListNative />);
    fireEvent.press(getByTestId("notifications-mark-all-read"));
    fireEvent.press(getByTestId("notifications-clear"));
    expect(mockAlerts.markAllRead).toHaveBeenCalledTimes(1);
    expect(mockAlerts.clearAll).toHaveBeenCalledTimes(1);

    mockAlerts.unreadCount = 0;
    rerender(<NotificationListNative />);
    expect(queryByTestId("notifications-mark-all-read")).toBeNull();
    expect(getByTestId("notifications-clear")).toBeTruthy();
  });
});
