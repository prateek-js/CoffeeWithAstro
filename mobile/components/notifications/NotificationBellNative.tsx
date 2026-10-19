import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { withAlpha } from "@/components/ui";
import { useTransitAlerts } from "@/lib/transit-alerts";
import { fonts, useTheme } from "@/lib/theme";

/**
 * Bell with an unread badge, the native counterpart of web's
 * `NotificationCenter` button. Tapping opens the notifications screen
 * (mobile uses a screen instead of web's dropdown panel).
 */
export function NotificationBellNative() {
  const { theme } = useTheme();
  const c = theme.colors;
  const router = useRouter();
  const { unreadCount } = useTransitAlerts();

  return (
    <Pressable
      onPress={() => router.push("/(tabs)/kundlis/notifications")}
      accessibilityRole="button"
      accessibilityLabel={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
      testID="notification-bell"
      style={{
        padding: 8,
        borderRadius: theme.radii.sm,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.surface,
      }}
    >
      <Ionicons name="notifications-outline" size={18} color={c.foreground} />
      {unreadCount > 0 && (
        <View
          testID="unread-badge"
          style={{
            position: "absolute",
            top: -6,
            right: -6,
            minWidth: 20,
            height: 20,
            paddingHorizontal: 4,
            borderRadius: 10,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 1,
            borderColor: withAlpha(c.primary, 0.3),
            backgroundColor: withAlpha(c.primary, 0.15),
          }}
        >
          <Text style={{ color: c.primary, fontFamily: fonts.sans, fontSize: 10, fontWeight: "600" }}>
            {unreadCount > 9 ? "9+" : unreadCount}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
