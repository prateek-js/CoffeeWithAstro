import type { ReactNode } from "react";
import { Text, View, type StyleProp, type ViewStyle } from "react-native";

import { fonts, useTheme } from "@/lib/theme";

import { withAlpha } from "./color";

/** Native port of `frontend/components/ui/SectionHeading.tsx`. */
export interface SectionHeadingProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  as?: "h1" | "h2" | "h3";
  style?: StyleProp<ViewStyle>;
}

const SIZES = { h1: 24, h2: 18, h3: 16 } as const;

export function SectionHeading({ title, subtitle, action, as = "h1", style }: SectionHeadingProps) {
  const { theme } = useTheme();

  return (
    <View style={[{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16 }, style]}>
      <View style={{ flexShrink: 1, gap: 4 }}>
        <Text
          accessibilityRole="header"
          style={{ color: theme.colors.foreground, fontFamily: fonts.serif, fontSize: SIZES[as], fontWeight: "600" }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text style={{ color: withAlpha(theme.colors.foreground, 0.7), fontSize: 14 }}>{subtitle}</Text>
        ) : null}
      </View>
      {action ? <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>{action}</View> : null}
    </View>
  );
}
