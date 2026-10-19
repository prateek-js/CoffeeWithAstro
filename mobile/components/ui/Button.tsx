import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";

import { fonts, useTheme } from "@/lib/theme";

/** Variant names mirror `frontend/components/ui/Button.tsx`. */
export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "dangerGhost";
export type ButtonSize = "sm" | "md";

export interface ButtonProps extends Omit<PressableProps, "style" | "children"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Disables the button and shows a spinner while an async action is in flight. */
  isLoading?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  children?: ReactNode;
}

const SIZES: Record<ButtonSize, { paddingHorizontal: number; paddingVertical: number; fontSize: number }> = {
  sm: { paddingHorizontal: 10, paddingVertical: 4, fontSize: 12 },
  md: { paddingHorizontal: 16, paddingVertical: 8, fontSize: 14 },
};

export function Button({
  variant = "primary",
  size = "md",
  isLoading = false,
  disabled,
  style,
  textStyle,
  children,
  ...rest
}: ButtonProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  const palette: Record<ButtonVariant, { bg: string; border: string; fg: string }> = {
    primary: { bg: c.primary, border: c.primary, fg: c.primaryForeground },
    secondary: { bg: c.surfaceMuted, border: c.border, fg: c.foreground },
    outline: { bg: "transparent", border: c.border, fg: c.foreground },
    ghost: { bg: "transparent", border: "transparent", fg: c.foreground },
    danger: { bg: c.danger, border: c.danger, fg: c.primaryForeground },
    dangerGhost: { bg: "transparent", border: "transparent", fg: c.danger },
  };
  const { bg, border, fg } = palette[variant];
  const isBare = variant === "ghost" || variant === "dangerGhost";
  const sz = SIZES[size];
  const isDisabled = Boolean(disabled) || isLoading;

  const labelStyle: TextStyle = {
    color: fg,
    fontFamily: fonts.sans,
    fontSize: sz.fontSize,
    fontWeight: "500",
    textDecorationLine: isBare ? "underline" : "none",
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: isLoading }}
      disabled={isDisabled}
      style={({ pressed }) => [
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          borderWidth: 1,
          borderColor: border,
          backgroundColor: bg,
          borderRadius: isBare ? 0 : theme.radii.sm,
          paddingHorizontal: sz.paddingHorizontal,
          paddingVertical: sz.paddingVertical,
          opacity: isDisabled ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}
      {...rest}
    >
      {isLoading && <ActivityIndicator size="small" color={fg} />}
      {typeof children === "string" || typeof children === "number" ? (
        <Text style={[labelStyle, textStyle]}>{children}</Text>
      ) : (
        children
      )}
    </Pressable>
  );
}
