import { Circle, Ellipse, G, Text as SvgText, TSpan } from "react-native-svg";

import type { PlanetaryPosition } from "@/lib/moon-transit-engine";
import type { TransitPlanetAnalytics } from "@/lib/transit-lenses";
import type { ThemeColors } from "@/lib/theme";

import { describePlanetMark } from "./geometry";

interface TransitPlanetMarkNativeProps {
  planet: PlanetaryPosition;
  analytics: TransitPlanetAnalytics;
  colors: ThemeColors;
  fontSize?: number;
}

/**
 * One planet inside a North/South chart cell, drawn around the origin of the
 * surrounding `<G transform>`. Carries the Ashtakavarga score, a Vedha cross,
 * the Maha/Antar Dasha tag and glow. Every status is text (not colour alone)
 * and is repeated in the accessibility label.
 */
export function TransitPlanetMarkNative({
  planet,
  analytics,
  colors,
  fontSize = 9,
}: TransitPlanetMarkNativeProps) {
  const isMoon = planet.name === "Moon";

  return (
    <G testID={`chart-mark-${analytics.key}`} accessibilityLabel={describePlanetMark(analytics)}>
      {analytics.dashaRole && (
        <Ellipse
          cx={0}
          cy={-3}
          rx={22}
          ry={8}
          fill={colors.primary}
          fillOpacity={0.2}
          stroke={colors.primary}
          strokeOpacity={0.6}
          strokeWidth={1}
          testID={`dasha-glow-${analytics.key}`}
        />
      )}
      {isMoon && (
        <Circle
          cx={0}
          cy={-3}
          r={9}
          fill={colors.accent}
          fillOpacity={0.3}
          stroke={colors.accent}
          strokeWidth={1}
        />
      )}
      <SvgText x={0} y={0} textAnchor="middle" fontSize={fontSize} fontWeight="600" fill={colors.foreground}>
        {planet.symbol} {planet.name.slice(0, 2)}
        {analytics.isRetrograde ? "ᴿ" : ""}
        {analytics.bavScore !== null && (
          <TSpan fontSize={fontSize - 1.5} fontWeight="700" fill={colors.accent}>
            {` ${analytics.bavScore}`}
          </TSpan>
        )}
        {analytics.vedha.isBlocked && (
          <TSpan fontSize={fontSize - 2} fontWeight="700" fill={colors.danger}>
            {" ✕V"}
          </TSpan>
        )}
        {analytics.dashaRole && (
          <TSpan fontSize={fontSize - 3} fontWeight="700" fill={colors.primary}>
            {analytics.dashaRole === "maha" ? " MD" : " AD"}
          </TSpan>
        )}
      </SvgText>
    </G>
  );
}
