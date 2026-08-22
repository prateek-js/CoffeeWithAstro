import { Stack } from "expo-router";

export default function KundlisLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: "My Kundlis" }} />
      <Stack.Screen name="new" options={{ title: "New Kundli", presentation: "modal" }} />
      <Stack.Screen name="[id]/index" options={{ title: "Kundli" }} />
      <Stack.Screen name="[id]/chart" options={{ title: "Birth Chart" }} />
    </Stack>
  );
}
