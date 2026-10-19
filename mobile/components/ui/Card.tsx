import type { ReactNode } from "react";
import { Pressable, View, type StyleProp, type ViewProps, type ViewStyle } from "react-native";

import { ELEVATION, useTheme } from "@/lib/theme";

import { withAlpha } from "./color";

/** Native port of `frontend/components/ui/Card.tsx`: bordered `surface` container. */
export interface CardProps extends ViewProps {
  /** Makes the whole card a press target (web: `hoverable`). */
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

export function Card({ onPress, style, children, ...rest }: CardProps) {
  const { theme } = useTheme();
  const base: ViewStyle = {
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    padding: 16,
    ...ELEVATION.sm,
  };

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [
          base,
          pressed && { borderColor: withAlpha(theme.colors.primary, 0.6) },
          style,
        ]}
        {...rest}
      >
        {children}
      </Pressable>
    );
  }

  return (
    <View style={[base, style]} {...rest}>
      {children}
    </View>
  );
}
