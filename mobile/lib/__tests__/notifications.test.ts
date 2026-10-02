import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import {
  DEFAULT_EAS_PROJECT_ID,
  cancelAllNotifications,
  cancelNotification,
  getEasProjectId,
  registerForPushNotificationsAsync,
  scheduleLocalNotification,
} from "../notifications";

describe("mobile notifications module", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (Device as unknown as { isDevice: boolean }).isDevice = true;
    (Platform as unknown as { OS: string }).OS = "ios";
  });

  describe("getEasProjectId", () => {
    it("returns configured projectId from Constants or default fallback", () => {
      const projectId = getEasProjectId();
      expect(projectId).toBe("ae97f13f-e162-4528-acac-055331aa55be");
      expect(DEFAULT_EAS_PROJECT_ID).toBe("ae97f13f-e162-4528-acac-055331aa55be");
    });
  });

  describe("registerForPushNotificationsAsync", () => {
    it("returns null on web", async () => {
      (Platform as unknown as { OS: string }).OS = "web";
      const token = await registerForPushNotificationsAsync();
      expect(token).toBeNull();
      expect(Notifications.getPermissionsAsync).not.toHaveBeenCalled();
    });

    it("returns null when running on a simulator/emulator", async () => {
      (Device as unknown as { isDevice: boolean }).isDevice = false;
      const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

      const token = await registerForPushNotificationsAsync();
      expect(token).toBeNull();
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining("require a physical device")
      );
      warnSpy.mockRestore();
    });

    it("configures notification channel on Android", async () => {
      (Platform as unknown as { OS: string }).OS = "android";
      await registerForPushNotificationsAsync();

      expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
        "default",
        expect.objectContaining({
          name: "Default",
          importance: Notifications.AndroidImportance.MAX,
          lightColor: "#208AEF",
        })
      );
    });

    it("requests permissions if existing status is not granted", async () => {
      (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({
        status: "undetermined",
      });
      (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({
        status: "granted",
      });

      const token = await registerForPushNotificationsAsync();
      expect(Notifications.requestPermissionsAsync).toHaveBeenCalled();
      expect(token).toBe("ExponentPushToken[mock-token-12345]");
    });

    it("returns null if permission is denied", async () => {
      (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({
        status: "denied",
      });
      (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({
        status: "denied",
      });
      const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

      const token = await registerForPushNotificationsAsync();
      expect(token).toBeNull();
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining("Permission not granted")
      );
      warnSpy.mockRestore();
    });

    it("acquires Expo push token with the configured EAS project ID", async () => {
      const token = await registerForPushNotificationsAsync();
      expect(Notifications.getExpoPushTokenAsync).toHaveBeenCalledWith({
        projectId: "ae97f13f-e162-4528-acac-055331aa55be",
      });
      expect(token).toBe("ExponentPushToken[mock-token-12345]");
    });

    it("handles getExpoPushTokenAsync errors gracefully", async () => {
      (Notifications.getExpoPushTokenAsync as jest.Mock).mockRejectedValueOnce(
        new Error("Network failure")
      );
      const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

      const token = await registerForPushNotificationsAsync();
      expect(token).toBeNull();
      expect(errorSpy).toHaveBeenCalled();
      errorSpy.mockRestore();
    });
  });

  describe("scheduleLocalNotification", () => {
    it("calls Notifications.scheduleNotificationAsync with content and trigger", async () => {
      const id = await scheduleLocalNotification({
        title: "Celestial Transit Alert",
        body: "Jupiter is moving into your 10th house.",
        seconds: 60,
        data: { transitId: "jup-10" },
      });

      expect(id).toBe("mock-notification-id");
      expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith({
        content: {
          title: "Celestial Transit Alert",
          body: "Jupiter is moving into your 10th house.",
          data: { transitId: "jup-10" },
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: 60,
        },
      });
    });

    it("schedules immediate notification when seconds is omitted", async () => {
      await scheduleLocalNotification({
        title: "Immediate Alert",
        body: "Hello now!",
      });

      expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith({
        content: {
          title: "Immediate Alert",
          body: "Hello now!",
          data: undefined,
          sound: true,
        },
        trigger: null,
      });
    });
  });

  describe("cancelNotification and cancelAllNotifications", () => {
    it("cancels individual notification by ID", async () => {
      await cancelNotification("test-id-123");
      expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith("test-id-123");
    });

    it("cancels all scheduled notifications", async () => {
      await cancelAllNotifications();
      expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
    });
  });
});
