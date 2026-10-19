import { FlatList, Text, View } from "react-native";

import { Badge, Button, Card, ScreenBackground, withAlpha, type BadgeVariant } from "@/components/ui";
import { useTransitAlerts } from "@/lib/transit-alerts";
import type { TransitEventSeverity } from "@/lib/transit-events";
import { fonts, useTheme } from "@/lib/theme";

const SEVERITY_BADGE: Record<TransitEventSeverity, BadgeVariant> = {
  info: "accent",
  success: "success",
  warning: "warning",
  danger: "danger",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatEventDate(observedOn: string): string {
  const [y, m, d] = observedOn.split("-").map(Number);
  if (!y || !m || !d || m < 1 || m > 12) return observedOn;
  return `${MONTHS[m - 1]} ${d}`;
}

/**
 * The cosmic-alerts inbox, the native counterpart of web's NotificationCenter
 * panel: events with a severity badge, tap to mark read, mark-all-read and
 * clear actions.
 */
export function NotificationListNative() {
  const { theme } = useTheme();
  const c = theme.colors;
  const { events, readIds, unreadCount, markRead, markAllRead, clearAll } = useTransitAlerts();

  return (
    <ScreenBackground style={{ flex: 1, padding: 16, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <Text style={{ color: c.foreground, fontFamily: fonts.serif, fontSize: 18, fontWeight: "500" }}>
          Cosmic alerts
        </Text>
        {events.length > 0 && (
          <View style={{ flexDirection: "row", gap: 6 }}>
            {unreadCount > 0 && (
              <Button variant="ghost" size="sm" onPress={markAllRead} testID="notifications-mark-all-read">
                Mark all read
              </Button>
            )}
            <Button variant="ghost" size="sm" onPress={clearAll} testID="notifications-clear">
              Clear
            </Button>
          </View>
        )}
      </View>

      {events.length === 0 ? (
        <Text
          testID="notifications-empty"
          style={{ color: withAlpha(c.foreground, 0.7), fontFamily: fonts.sans, fontSize: 14 }}
        >
          No cosmic alerts yet — the sky is quiet.
        </Text>
      ) : (
        <FlatList
          data={events}
          keyExtractor={(event) => event.id}
          contentContainerStyle={{ gap: 8 }}
          renderItem={({ item: event }) => {
            const isRead = readIds.has(event.id);
            return (
              <Card
                onPress={() => markRead(event.id)}
                testID={`notification-${event.id}`}
                accessibilityState={{ selected: !isRead }}
                style={{
                  gap: 8,
                  borderColor: isRead ? c.border : withAlpha(c.primary, 0.4),
                  backgroundColor: c.surfaceMuted,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                  <Text
                    style={{
                      flex: 1,
                      color: isRead ? withAlpha(c.foreground, 0.6) : c.foreground,
                      fontFamily: fonts.sans,
                      fontSize: 14,
                      fontWeight: "500",
                    }}
                  >
                    {event.detail}
                  </Text>
                  {!isRead && (
                    <View
                      testID={`notification-unread-${event.id}`}
                      style={{ marginTop: 4, width: 8, height: 8, borderRadius: 4, backgroundColor: c.primary }}
                    />
                  )}
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Badge variant={SEVERITY_BADGE[event.severity]}>{event.kind}</Badge>
                  <Text style={{ color: withAlpha(c.foreground, 0.6), fontFamily: fonts.sans, fontSize: 12 }}>
                    {formatEventDate(event.observedOn)}
                  </Text>
                </View>
              </Card>
            );
          }}
        />
      )}
    </ScreenBackground>
  );
}
