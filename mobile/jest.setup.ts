// Jest setup for the mobile component tests (TASK-037).
//
// jest-expo's preset mocks most native modules already; these are the
// project-specific stubs the reviewed components need.
jest.mock("@/lib/theme", () => {
  const theme = {
    name: "cosmic-dark",
    colorScheme: "dark",
    radii: { sm: 6, md: 12, lg: 20, xl: 28 },
    colors: {
      background: "#ffffff",
      foreground: "#111111",
      primary: "#7c5cff",
      primaryForeground: "#ffffff",
      surface: "#f5f5f5",
      surfaceMuted: "#eeeeee",
      border: "#dddddd",
      accent: "#0a7d33",
      warning: "#b45309",
      danger: "#dc2626",
      success: "#16a34a",
    },
  };
  return {
    useTheme: () => ({ theme }),
    fonts: { sans: undefined, serif: undefined, mono: undefined },
    ELEVATION: {
      sm: { shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
      md: { shadowColor: "#000", shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
      lg: { shadowColor: "#000", shadowOpacity: 0.28, shadowRadius: 32, shadowOffset: { width: 0, height: 12 }, elevation: 8 },
    },
    // Re-exported so components importing the theme object type still work.
    theme,
  };
});

jest.mock("@/lib/auth", () => ({
  useAuth: () => ({ token: "test-token", user: null, signIn: jest.fn(), signOut: jest.fn() }),
}));

// expo-router's useFocusEffect, as used by ChartLimitCounterNative. The
// mock models real focus semantics: the callback runs immediately on
// focus, and the PREVIOUS focus's cleanup runs only when the next focus
// callback arrives (never synchronously — that would cancel the in-flight
// async work before its promises resolve). Each re-render that passes a
// new callback identity counts as a re-focus, matching how the component
// re-fetches when its token changes.
let mockLastFocusCleanup: (() => void) | void;
jest.mock("expo-router", () => ({
  useFocusEffect: (callback: () => void | (() => void)) => {
    if (typeof mockLastFocusCleanup === "function") mockLastFocusCleanup();
    mockLastFocusCleanup = callback();
  },
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
}));

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock("expo-notifications", () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn().mockResolvedValue({ status: "granted", granted: true }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ status: "granted", granted: true }),
  getExpoPushTokenAsync: jest.fn().mockResolvedValue({ data: "ExponentPushToken[mock-token-12345]" }),
  setNotificationChannelAsync: jest.fn().mockResolvedValue(null),
  addNotificationReceivedListener: jest.fn().mockReturnValue({ remove: jest.fn() }),
  addNotificationResponseReceivedListener: jest.fn().mockReturnValue({ remove: jest.fn() }),
  scheduleNotificationAsync: jest.fn().mockResolvedValue("mock-notification-id"),
  cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
  cancelAllScheduledNotificationsAsync: jest.fn().mockResolvedValue(undefined),
  AndroidImportance: {
    MAX: 5,
    HIGH: 4,
    DEFAULT: 3,
    LOW: 2,
    MIN: 1,
    NONE: 0,
  },
  SchedulableTriggerInputTypes: {
    TIME_INTERVAL: "timeInterval",
    DATE: "date",
    DAILY: "daily",
    WEEKLY: "weekly",
    MONTHLY: "monthly",
    YEARLY: "yearly",
  },
}));

let mockDeviceIsDevice = true;
jest.mock("expo-device", () => ({
  get isDevice() {
    return mockDeviceIsDevice;
  },
  set isDevice(val: boolean) {
    mockDeviceIsDevice = val;
  },
}));

jest.mock("expo-constants", () => ({
  expoConfig: {
    extra: {
      eas: {
        projectId: "ae97f13f-e162-4528-acac-055331aa55be",
      },
    },
  },
}));

