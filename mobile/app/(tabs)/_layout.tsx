import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";

import { useFeature } from "@/lib/feature-flags-context";
import { useTheme } from "@/lib/theme";

/**
 * Bottom tabs mirror web's dashboard nav (`frontend/lib/dashboard-tabs.ts`):
 * Daily Brew, Birth Chart, Saved Charts, Dream Oracle, Upgrade & Credits.
 * Assistant is the one mobile-only extra. Labels are shortened to fit six
 * tabs. Brew and Chart act on the active kundli (`lib/active-kundli.tsx`);
 * the per-kundli tools (run rules, synastry, coffee reader, ...) stay in the
 * Saved tab's stack. The rule builder is out of scope for mobile.
 */
export default function TabsLayout() {
  const { theme } = useTheme();
  const c = theme.colors;
  // Feature-flagged tabs: `href: null` removes the tab button; hidden and
  // pending are both treated as "don't show".
  const assistantAccess = useFeature("ai_assistant").access;
  const showAssistantTab = assistantAccess !== "hidden" && assistantAccess !== "pending";
  const dreamAccess = useFeature("dream_oracle").access;
  const showDreamTab = dreamAccess !== "hidden" && dreamAccess !== "pending";

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.foreground,
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border },
        tabBarLabelStyle: { fontSize: 10 },
      }}
    >
      <Tabs.Screen
        name="brew"
        options={{
          title: "Brew",
          tabBarIcon: ({ color, size }) => <Ionicons name="cafe-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="chart"
        options={{
          title: "Chart",
          tabBarIcon: ({ color, size }) => <Ionicons name="planet-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="kundlis"
        options={{
          title: "Saved",
          tabBarIcon: ({ color, size }) => <Ionicons name="albums-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="dream"
        options={{
          title: "Dream",
          href: showDreamTab ? undefined : null,
          tabBarIcon: ({ color, size }) => <Ionicons name="moon-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="upgrade"
        options={{
          title: "Upgrade",
          tabBarIcon: ({ color, size }) => <Ionicons name="sparkles-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="assistant"
        options={{
          title: "Assistant",
          href: showAssistantTab ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="chatbubble-ellipses-outline" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
