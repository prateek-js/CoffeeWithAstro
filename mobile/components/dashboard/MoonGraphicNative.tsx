import { useId } from "react";
import { View } from "react-native";
import Svg, { Circle, ClipPath, Defs, G, RadialGradient, Stop } from "react-native-svg";

import { useTheme } from "@/lib/theme";

export interface MoonGraphicNativeProps {
  size?: "sm" | "md" | "lg";
  illuminationPercent: number;
  waxing: boolean;
}

const DIMENSIONS: Record<"sm" | "md" | "lg", number> = {
  sm: 40,
  md: 80,
  lg: 144,
};

const CRATERS: { cx: number; cy: number; r: number; opacity: number }[] = [
  { cx: 40, cy: 36, r: 4.5, opacity: 0.3 },
  { cx: 58, cy: 44, r: 6, opacity: 0.22 },
  { cx: 46, cy: 58, r: 3, opacity: 0.28 },
  { cx: 62, cy: 62, r: 3.5, opacity: 0.2 },
  { cx: 36, cy: 50, r: 2.2, opacity: 0.25 },
];

/**
 * `react-native-svg` port of `frontend/components/dashboard/MoonGraphic.tsx`.
 * Same two-circle terminator technique: a lit disc is overlaid by a
 * same-radius dark disc offset horizontally by 2R * illuminationFraction —
 * no per-phase image assets, theme tokens only (no `var(--...)` CSS vars).
 */
export function MoonGraphicNative({ size = "md", illuminationPercent, waxing }: MoonGraphicNativeProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const uid = useId();
  const dimension = DIMENSIONS[size];

  const R = 38;
  const fraction = Math.min(1, Math.max(0, illuminationPercent / 100));
  const offset = 2 * R * fraction;
  const dx = waxing ? -offset : offset;

  const clipId = `moon-disc-clip-${uid}`;
  const litGradId = `moon-lit-grad-${uid}`;

  return (
    <View style={{ width: dimension, height: dimension }}>
      <Svg viewBox="0 0 100 100" width="100%" height="100%" accessibilityLabel="Moon phase graphic">
        <Defs>
          <ClipPath id={clipId}>
            <Circle cx={50} cy={50} r={R} />
          </ClipPath>
          <RadialGradient id={litGradId} cx="50%" cy="50%" r="55%">
            <Stop offset="0%" stopColor={c.accent} />
            <Stop offset="100%" stopColor={c.primary} />
          </RadialGradient>
        </Defs>

        <G clipPath={`url(#${clipId})`}>
          <Circle cx={50} cy={50} r={R} fill={`url(#${litGradId})`} />
          {CRATERS.map((crater, i) => (
            <Circle
              key={i}
              cx={crater.cx}
              cy={crater.cy}
              r={crater.r}
              fill={c.border}
              opacity={crater.opacity}
            />
          ))}
          <Circle cx={50 + dx} cy={50} r={R} fill={c.surfaceMuted} />
        </G>

        <Circle cx={50} cy={50} r={R} fill="none" stroke={c.border} strokeWidth={1.5} />
      </Svg>
    </View>
  );
}
