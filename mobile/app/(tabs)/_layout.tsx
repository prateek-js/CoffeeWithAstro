import { Tabs } from "expo-router";

/**
 * Single "Kundlis" tab (Task 22). The rule builder (plan.md's other
 * signed-in surface) is explicitly out of scope for mobile in this task, so
 * there is only one tab for now — this layout is the natural place to add
 * more once later tasks bring additional mobile surfaces in scope.
 */
export default function TabsLayout() {
  return (
    <Tabs>
      <Tabs.Screen name="kundlis" options={{ title: "Kundlis", headerShown: false }} />
    </Tabs>
  );
}
