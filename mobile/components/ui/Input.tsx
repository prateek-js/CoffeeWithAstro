import { Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";

import { fonts, useTheme } from "@/lib/theme";

import { withAlpha } from "./color";

/** Native port of `frontend/components/ui/Input.tsx` (label / error / helperText). */
export interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  helperText?: string;
  containerStyle?: StyleProp<ViewStyle>;
}

export function Input({ label, error, helperText, containerStyle, style, ...rest }: InputProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  return (
    <View style={[{ gap: 4 }, containerStyle]}>
      {label ? (
        <Text style={{ color: c.foreground, fontFamily: fonts.sans, fontSize: 14, fontWeight: "500" }}>
          {label}
        </Text>
      ) : null}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={withAlpha(c.foreground, 0.4)}
        style={[
          {
            borderWidth: 1,
            borderColor: error ? c.danger : c.border,
            borderRadius: theme.radii.sm,
            backgroundColor: c.surface,
            color: c.foreground,
            fontFamily: fonts.sans,
            fontSize: 15,
            paddingHorizontal: 12,
            paddingVertical: 10,
          },
          style,
        ]}
        {...rest}
      />
      {error ? (
        <Text style={{ color: c.danger, fontSize: 14 }}>{error}</Text>
      ) : helperText ? (
        <Text style={{ color: withAlpha(c.foreground, 0.7), fontSize: 12 }}>{helperText}</Text>
      ) : null}
    </View>
  );
}
