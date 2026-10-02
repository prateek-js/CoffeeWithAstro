import { useEffect, useState } from "react";
import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";

/**
 * Configure default foreground notification behavior:
 * Display an alert banner, play sound, and update badge when notification arrives while app is foregrounded.
 */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

/**
 * Fallback EAS Project ID configured for CoffeeWithAstro mobile app.
 */
export const DEFAULT_EAS_PROJECT_ID = "ae97f13f-e162-4528-acac-055331aa55be";

/**
 * Retrieves the EAS Project ID from app configuration or fallback constant.
 */
export function getEasProjectId(): string {
  const configProjectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;

  return configProjectId || DEFAULT_EAS_PROJECT_ID;
}

export interface RegisterPushResult {
  token: string | null;
  status: "granted" | "denied" | "undetermined" | "simulator" | "error";
  error?: string;
}

/**
 * Registers the device for Expo Push Notifications.
 * - Creates default notification channel on Android.
 * - Checks physical device requirement.
 * - Requests permissions if not yet granted.
 * - Retrieves and returns the Expo push token (ExponentPushToken[...]).
 */
export async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (Platform.OS === "web") {
    return null;
  }

  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "Default",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#208AEF",
      });
    }

    if (!Device.isDevice) {
      console.warn("[Notifications] Push notifications require a physical device.");
      return null;
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== "granted") {
      console.warn("[Notifications] Permission not granted for push notifications.");
      return null;
    }

    const projectId = getEasProjectId();
    const tokenResponse = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );

    return tokenResponse.data;
  } catch (error) {
    console.error("[Notifications] Failed to register for push notifications:", error);
    return null;
  }
}

/**
 * Schedules a local notification.
 */
export async function scheduleLocalNotification({
  title,
  body,
  data,
  seconds,
}: {
  title: string;
  body: string;
  data?: Record<string, unknown>;
  seconds?: number;
}): Promise<string> {
  return await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      data,
      sound: true,
    },
    trigger: seconds
      ? {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds,
        }
      : null,
  });
}

/**
 * Cancels a previously scheduled notification by identifier.
 */
export async function cancelNotification(identifier: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(identifier);
}

/**
 * Cancels all scheduled notifications.
 */
export async function cancelAllNotifications(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}

/**
 * Subscribes to notifications received while the app is foregrounded.
 */
export function addNotificationReceivedListener(
  listener: (notification: Notifications.Notification) => void
): Notifications.Subscription {
  return Notifications.addNotificationReceivedListener(listener);
}

/**
 * Subscribes to user interactions with notifications (e.g. tapping on a banner).
 */
export function addNotificationResponseListener(
  listener: (response: Notifications.NotificationResponse) => void
): Notifications.Subscription {
  return Notifications.addNotificationResponseReceivedListener(listener);
}

export interface UseNotificationsResult {
  expoPushToken: string | null;
  notification: Notifications.Notification | null;
  error: Error | null;
}

/**
 * React hook to register for push notifications and subscribe to notification events.
 */
export function useNotifications(): UseNotificationsResult {
  const [expoPushToken, setExpoPushToken] = useState<string | null>(null);
  const [notification, setNotification] = useState<Notifications.Notification | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let isMounted = true;

    registerForPushNotificationsAsync()
      .then((token) => {
        if (isMounted) setExpoPushToken(token);
      })
      .catch((err) => {
        if (isMounted) setError(err instanceof Error ? err : new Error(String(err)));
      });

    const receivedSub = addNotificationReceivedListener((incoming) => {
      if (isMounted) setNotification(incoming);
    });

    const responseSub = addNotificationResponseListener((response) => {
      console.log(
        "[Notifications] User responded to notification:",
        response.notification.request.content
      );
    });

    return () => {
      isMounted = false;
      receivedSub.remove();
      responseSub.remove();
    };
  }, []);

  return { expoPushToken, notification, error };
}
