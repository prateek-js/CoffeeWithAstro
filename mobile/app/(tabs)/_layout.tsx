import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";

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
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="chatbubble-ellipses-outline" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
