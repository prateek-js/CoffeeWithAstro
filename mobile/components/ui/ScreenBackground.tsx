import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

import { useTheme } from "@/lib/theme";

import { withAlpha } from "./color";

/**
 * Themed screen wrapper: the static, animation-free native counterpart of
 * web's `AnimatedCelestialBackground` — `background` fill plus two faint
 * primary/accent nebula discs in the same corners web places them.
 */
export function ScreenBackground({
  children,
  style,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { theme } = useTheme();
  const c = theme.colors;

  return (
    <View style={[{ flex: 1, overflow: "hidden", backgroundColor: c.background }, style]}>
      <View
        pointerEvents="none"
        testID="screen-background-nebula-a"
        style={{
          position: "absolute",
          top: -90,
          left: -60,
          width: 260,
          height: 260,
          borderRadius: 130,
          backgroundColor: withAlpha(c.primary, 0.1),
        }}
      />
      <View
        pointerEvents="none"
        testID="screen-background-nebula-b"
        style={{
          position: "absolute",
          bottom: -120,
          right: -80,
          width: 320,
          height: 320,
          borderRadius: 160,
          backgroundColor: withAlpha(c.accent, 0.08),
        }}
      />
      {children}
    </View>
  );
}
