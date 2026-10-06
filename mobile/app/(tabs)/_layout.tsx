import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";

import { useFeature } from "@/lib/feature-flags-context";
import { useTheme } from "@/lib/theme";

/**
 * "Kundlis" (Task 22) + "Assistant" (TASK-025) tabs. The rule builder
 * (plan.md's other signed-in surface) is explicitly out of scope for
 * mobile. TASK-025 is the first theme-aware use of this file — icons are
 * tinted via `useTheme()` to match the active/inactive tab colors.
 */
export default function TabsLayout() {
  const { theme } = useTheme();
  const c = theme.colors;
  // TASK-039: the Assistant tab follows the ai_assistant flag. `href: null`
  // removes the tab button; hidden/pending are both treated as "don't show".
  const assistantAccess = useFeature("ai_assistant").access;
  const showAssistantTab = assistantAccess !== "hidden" && assistantAccess !== "pending";

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.foreground,
      }}
    >
      <Tabs.Screen
        name="kundlis"
        options={{
          title: "Kundlis",
          headerShown: false,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="planet-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="assistant"
        options={{
          title: "Assistant",
          headerShown: false,
          href: showAssistantTab ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="chatbubble-ellipses-outline" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
