import type { ReactNode } from "react";
import { Text, View, type StyleProp, type ViewProps, type ViewStyle } from "react-native";

import { fonts, useTheme } from "@/lib/theme";

import { withAlpha } from "./color";

/** Variant names mirror `frontend/components/ui/Badge.tsx`. */
export type BadgeVariant = "neutral" | "primary" | "accent" | "success" | "warning" | "danger";

export interface BadgeProps extends ViewProps {
  variant?: BadgeVariant;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

export function Badge({ variant = "neutral", style, children, ...rest }: BadgeProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  const palette = {
    neutral: { bg: c.surfaceMuted, border: c.border, fg: withAlpha(c.foreground, 0.8) },
    primary: { bg: withAlpha(c.primary, 0.15), border: withAlpha(c.primary, 0.3), fg: c.primary },
    accent: { bg: withAlpha(c.accent, 0.15), border: withAlpha(c.accent, 0.3), fg: c.accent },
    success: { bg: withAlpha(c.success, 0.15), border: withAlpha(c.success, 0.3), fg: c.success },
    warning: { bg: withAlpha(c.warning, 0.15), border: withAlpha(c.warning, 0.3), fg: c.warning },
    danger: { bg: withAlpha(c.danger, 0.15), border: withAlpha(c.danger, 0.3), fg: c.danger },
  }[variant];

  return (
    <View
      style={[
        {
          alignSelf: "flex-start",
          borderWidth: 1,
          borderColor: palette.border,
          backgroundColor: palette.bg,
          borderRadius: 999,
          paddingHorizontal: 8,
          paddingVertical: 2,
        },
        style,
      ]}
      {...rest}
    >
      {typeof children === "string" || typeof children === "number" ? (
        <Text style={{ color: palette.fg, fontFamily: fonts.sans, fontSize: 12, fontWeight: "500" }}>
          {children}
        </Text>
      ) : (
        children
      )}
    </View>
  );
}
