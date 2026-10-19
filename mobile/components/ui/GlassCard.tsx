import type { ReactNode } from "react";
import { Pressable, View, type StyleProp, type ViewProps, type ViewStyle } from "react-native";

import { ELEVATION, useTheme } from "@/lib/theme";

import { withAlpha } from "./color";

/**
 * Native port of `frontend/components/ui/GlassCard.tsx`. RN has no cheap
 * backdrop blur, so the glass look is a translucent surface with a top
 * highlight line and a faint corner glow.
 */
export interface GlassCardProps extends ViewProps {
  glow?: boolean;
  /** Makes the whole card a press target (web: `interactive`). */
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}

export function GlassCard({ glow = false, onPress, style, contentStyle, children, ...rest }: GlassCardProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  const base: ViewStyle = {
    overflow: "hidden",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: withAlpha(c.border, 0.7),
    backgroundColor: withAlpha(c.surface, 0.75),
    padding: 24,
    ...(glow ? { ...ELEVATION.lg, shadowColor: c.accent } : ELEVATION.md),
  };

  const inner = (
    <>
      <View
        pointerEvents="none"
        style={{ position: "absolute", top: 0, left: 0, right: 0, height: 1, backgroundColor: withAlpha(c.primary, 0.3) }}
      />
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: -48,
          right: -48,
          width: 128,
          height: 128,
          borderRadius: 64,
          backgroundColor: withAlpha(c.primary, 0.05),
        }}
      />
      <View style={contentStyle}>{children}</View>
    </>
  );

  if (onPress) {
    return (
      <Pressable accessibilityRole="button" onPress={onPress} style={[base, style]} {...rest}>
        {inner}
      </Pressable>
    );
  }
  return (
    <View style={[base, style]} {...rest}>
      {inner}
    </View>
  );
}
