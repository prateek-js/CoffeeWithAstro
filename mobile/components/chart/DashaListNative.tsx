import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Badge } from "@/components/ui";
import { withAlpha } from "@/components/ui/color";
import {
  DASHA_LEVEL_NAMES,
  DASHA_PLANET_SYMBOLS,
  formatDashaDate,
  formatDashaDuration,
  getSubPeriods,
  isDashaActive,
} from "@/lib/dasha";
import { fonts, useTheme } from "@/lib/theme";
import type { DashaNode, DashaTree } from "@/types/chart";

/**
 * Vimshottari Dasha timeline, native port of
 * `frontend/components/chart/DashaTimeline.tsx`: Mahadashas first, tap a row
 * to drill into its Antardashas, then Pratyantars, Sukshmas and Pranas, with
 * a breadcrumb and Back button. The period containing today is highlighted.
 *
 * Plain `View` rows (no FlatList): the chart screen already scrolls.
 */
export interface DashaListNativeProps {
  dashas: DashaTree;
}

export function DashaListNative({ dashas }: DashaListNativeProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [navPath, setNavPath] = useState<DashaNode[]>([]);

  const depth = navPath.length;
  const levelName = DASHA_LEVEL_NAMES[Math.min(depth, DASHA_LEVEL_NAMES.length - 1)];
  const parent = depth > 0 ? navPath[depth - 1] : null;
  const list = parent ? getSubPeriods(parent) : (dashas?.dashas ?? []);

  return (
    <View testID="dasha-timeline" style={{ gap: 12 }}>
      <View style={{ gap: 8, borderBottomWidth: 1, borderBottomColor: withAlpha(c.border, 0.6), paddingBottom: 12 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
          <Pressable
            onPress={() => setNavPath([])}
            accessibilityRole="button"
            testID="dasha-breadcrumb-root"
          >
            <Text
              style={{
                color: depth === 0 ? c.primary : c.foreground,
                fontFamily: fonts.sans,
                fontSize: 12,
                fontWeight: depth === 0 ? "700" : "500",
                textDecorationLine: depth === 0 ? "none" : "underline",
              }}
            >
              Mahadashas
            </Text>
          </Pressable>
          {navPath.map((node, idx) => (
            <View key={`crumb-${node.lord}-${idx}`} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text style={{ color: withAlpha(c.foreground, 0.4), fontSize: 12 }}>/</Text>
              <Pressable
                onPress={() => setNavPath((prev) => prev.slice(0, idx + 1))}
                accessibilityRole="button"
                testID={`dasha-breadcrumb-${idx}`}
              >
                <Text
                  style={{
                    color: idx === depth - 1 ? c.primary : c.foreground,
                    fontFamily: fonts.sans,
                    fontSize: 12,
                    fontWeight: idx === depth - 1 ? "700" : "500",
                    textDecorationLine: idx === depth - 1 ? "none" : "underline",
                  }}
                >
                  {node.lord}
                </Text>
              </Pressable>
            </View>
          ))}
          {depth > 0 && (
            <Pressable
              onPress={() => setNavPath((prev) => prev.slice(0, -1))}
              accessibilityRole="button"
              accessibilityLabel="Go back to previous dasha level"
              testID="dasha-back-btn"
              style={{
                marginLeft: "auto",
                borderWidth: 1,
                borderColor: withAlpha(c.border, 0.8),
                backgroundColor: withAlpha(c.surface, 0.8),
                borderRadius: theme.radii.md,
                paddingHorizontal: 12,
                paddingVertical: 6,
              }}
            >
              <Text style={{ color: c.foreground, fontFamily: fonts.sans, fontSize: 12, fontWeight: "500" }}>
                ← Back
              </Text>
            </Pressable>
          )}
        </View>

        <Text style={{ color: c.foreground, fontFamily: fonts.serif, fontSize: 16, fontWeight: "500" }}>
          {depth === 0 ? "Vimshottari Mahadashas" : `${levelName}s of ${parent?.lord}`}
        </Text>
        <Text style={{ color: withAlpha(c.foreground, 0.55), fontFamily: fonts.sans, fontSize: 12 }}>
          {parent
            ? `${formatDashaDate(parent.start_date)} – ${formatDashaDate(parent.end_date)} · ${list.length} sub-periods`
            : "Select any Mahadasha to view its sub-periods"}
        </Text>
      </View>

      {list.length === 0 ? (
        <View
          style={{
            padding: 24,
            borderWidth: 1,
            borderStyle: "dashed",
            borderColor: withAlpha(c.border, 0.8),
            borderRadius: theme.radii.md,
          }}
        >
          <Text style={{ textAlign: "center", color: withAlpha(c.foreground, 0.6), fontSize: 13 }}>
            No sub-periods found for this dasha.
          </Text>
        </View>
      ) : (
        list.map((item) => {
          const children = getSubPeriods(item);
          const hasChildren = children.length > 0;
          const active = isDashaActive(item.start_date, item.end_date);
          const duration = formatDashaDuration(item.start_date, item.end_date);
          const rowTestId =
            depth === 0
              ? `mahadasha-row-${item.lord}`
              : depth === 1 && parent
                ? `antardasha-row-${parent.lord}-${item.lord}`
                : `dasha-row-${item.lord}`;
          return (
            <Pressable
              key={`${item.lord}-${item.start_date}`}
              disabled={!hasChildren}
              onPress={() => setNavPath((prev) => [...prev, item])}
              accessibilityRole={hasChildren ? "button" : undefined}
              testID={rowTestId}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                padding: 14,
                borderRadius: theme.radii.md,
                borderWidth: 1,
                borderColor: active ? withAlpha(c.primary, 0.6) : withAlpha(c.border, 0.7),
                backgroundColor: active ? withAlpha(c.primary, 0.08) : withAlpha(c.surface, 0.5),
              }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: active ? c.primary : withAlpha(c.primary, 0.1),
                }}
              >
                <Text
                  style={{
                    color: active ? c.primaryForeground : c.primary,
                    fontFamily: fonts.serif,
                    fontSize: 18,
                  }}
                >
                  {DASHA_PLANET_SYMBOLS[item.lord] ?? "✧"}
                </Text>
              </View>

              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <Text style={{ color: c.foreground, fontFamily: fonts.serif, fontSize: 16, fontWeight: "500" }}>
                    {item.lord}
                  </Text>
                  {active && (
                    <Badge variant="accent" testID={`${rowTestId}-active`}>
                      Active
                    </Badge>
                  )}
                </View>
                <Text style={{ color: withAlpha(c.foreground, 0.6), fontFamily: fonts.sans, fontSize: 12 }}>
                  {formatDashaDate(item.start_date)} – {formatDashaDate(item.end_date)}
                </Text>
              </View>

              <View style={{ alignItems: "flex-end", gap: 2 }}>
                {duration !== "" && (
                  <Text style={{ color: withAlpha(c.foreground, 0.7), fontFamily: fonts.mono, fontSize: 12 }}>
                    {duration}
                  </Text>
                )}
                <Text style={{ color: hasChildren ? c.primary : withAlpha(c.foreground, 0.4), fontSize: 12 }}>
                  {hasChildren ? `${children.length} ›` : "Terminal"}
                </Text>
              </View>
            </Pressable>
          );
        })
      )}
    </View>
  );
}
