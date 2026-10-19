import { fireEvent, render } from "@testing-library/react-native";

import { NotificationBellNative } from "../NotificationBellNative";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));

const mockAlerts = { unreadCount: 0 };
jest.mock("@/lib/transit-alerts", () => ({ useTransitAlerts: () => mockAlerts }));

beforeEach(() => {
  mockPush.mockClear();
  mockAlerts.unreadCount = 0;
});

describe("NotificationBellNative", () => {
  it("shows no badge when everything is read", () => {
    const { queryByTestId, getByLabelText } = render(<NotificationBellNative />);
    expect(queryByTestId("unread-badge")).toBeNull();
    expect(getByLabelText("Notifications")).toBeTruthy();
  });

  it("shows the unread count and announces it", () => {
    mockAlerts.unreadCount = 3;
    const { getByTestId, getByLabelText } = render(<NotificationBellNative />);
    expect(getByTestId("unread-badge")).toHaveTextContent("3");
    expect(getByLabelText("Notifications, 3 unread")).toBeTruthy();
  });

  it("caps the badge at 9+", () => {
    mockAlerts.unreadCount = 14;
    expect(render(<NotificationBellNative />).getByTestId("unread-badge")).toHaveTextContent("9+");
  });

  it("opens the notifications screen", () => {
    fireEvent.press(render(<NotificationBellNative />).getByTestId("notification-bell"));
    expect(mockPush).toHaveBeenCalledWith("/(tabs)/kundlis/notifications");
  });
});
