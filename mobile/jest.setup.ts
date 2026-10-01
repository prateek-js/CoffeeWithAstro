// Jest setup for the mobile component tests (TASK-037).
//
// jest-expo's preset mocks most native modules already; these are the
// project-specific stubs the reviewed components need.
jest.mock("@/lib/theme", () => {
  const theme = {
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
