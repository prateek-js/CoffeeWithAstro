import { Stack } from "expo-router";

import { useTheme } from "@/lib/theme";

export default function KundlisLayout() {
  const { theme } = useTheme();
  const c = theme.colors;
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.surface },
        headerTintColor: c.foreground,
        headerTitleStyle: { color: c.foreground },
        contentStyle: { backgroundColor: c.background },
      }}
    >
      <Stack.Screen name="index" options={{ title: "Saved Charts" }} />
      <Stack.Screen name="new" options={{ title: "New Kundli", presentation: "modal" }} />
      <Stack.Screen name="notifications" options={{ title: "Notifications" }} />
      <Stack.Screen name="rules/index" options={{ title: "Rules" }} />
      <Stack.Screen name="rules/[ruleId]" options={{ title: "Rule" }} />
      <Stack.Screen name="[id]/index" options={{ title: "Kundli" }} />
      <Stack.Screen name="[id]/edit" options={{ title: "Edit Kundli" }} />
      <Stack.Screen name="[id]/chart" options={{ title: "Birth Chart" }} />
      {/* Task 23 */}
      <Stack.Screen name="[id]/run-rules" options={{ title: "Run Rules" }} />
      <Stack.Screen name="[id]/results" options={{ title: "Results" }} />
      <Stack.Screen name="[id]/ai-chat" options={{ title: "AI Assistant" }} />
      {/* Task 39 */}
      <Stack.Screen name="[id]/daily-brew" options={{ title: "Daily Brew" }} />
      <Stack.Screen name="[id]/synastry" options={{ title: "Synastry" }} />
      <Stack.Screen name="[id]/predictions" options={{ title: "Predictions" }} />
      {/* Task 40 */}
      <Stack.Screen name="[id]/coffee-reader" options={{ title: "Coffee Cup Reader" }} />
    </Stack>
  );
}
