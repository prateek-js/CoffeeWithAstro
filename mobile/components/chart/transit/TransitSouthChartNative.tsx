import Svg, { G, Rect, Text as SvgText } from "react-native-svg";

import { ZODIAC_SIGNS, ZODIAC_SYMBOLS } from "@/lib/moon-transit-engine";
import type { ThemeColors } from "@/lib/theme";

import {
  SHUBHA_HOUSES,
  SOUTH_SIGN_GRID,
  anchorSignIndex,
  groupPlanetsByHouse,
  houseInLens,
  type TransitRenderProps,
} from "./geometry";
import { TransitPlanetMarkNative } from "./TransitPlanetMarkNative";

type NativeRenderProps = TransitRenderProps & { colors: ThemeColors };

/** South Indian grid (400x400): signs fixed in place, house numbers count from the lens anchor. */
export function TransitSouthChartNative({
  viewMode,
  baselines,
  planets,
  analytics,
  chandrashtamaHouse,
  inspectedHouse,
  onSelectHouse,
  colors,
}: NativeRenderProps) {
  const anchor = anchorSignIndex(viewMode, baselines);
  const moonHouse = houseInLens(analytics.moon, viewMode);
  const planetsByHouse = groupPlanetsByHouse(planets, analytics, viewMode);

  return (
    <Svg viewBox="0 0 400 400" width="100%" height="100%" testID="transit-chart-south">
      <Rect x={0} y={0} width={400} height={400} fill="none" stroke={colors.border} strokeWidth={1.2} />

      {SOUTH_SIGN_GRID.map(({ signIndex, col, row }) => {
        const x = col * 100;
        const y = row * 100;
        const houseNum = ((signIndex - anchor + 12) % 12) + 1;
        const isCurrentMoonHouse = moonHouse === houseNum;
        const isChandrashtama = houseNum === chandrashtamaHouse;
        const isFavorable = SHUBHA_HOUSES.includes(houseNum);

        let fill = "transparent";
        if (isCurrentMoonHouse) {
          fill = isChandrashtama ? "rgba(245, 158, 11, 0.28)" : "rgba(217, 119, 6, 0.22)";
        } else if (isChandrashtama) {
          fill = "rgba(239, 68, 68, 0.12)";
        } else if (isFavorable) {
          fill = "rgba(16, 185, 129, 0.08)";
        }
        if (inspectedHouse === houseNum) fill = "rgba(245, 158, 11, 0.35)";

        return (
          <G key={`south-sign-${signIndex}`} onPress={() => onSelectHouse(houseNum)} testID={`transit-south-house-${houseNum}`}>
            <Rect
              x={x}
              y={y}
              width={100}
              height={100}
              fill={fill}
              stroke={isCurrentMoonHouse ? colors.accent : colors.border}
              strokeWidth={isCurrentMoonHouse ? 2 : 0.8}
            />
            <SvgText x={x + 6} y={y + 14} fontSize={10} fontWeight="700" fill={colors.foreground} fillOpacity={0.8}>
              {`${ZODIAC_SYMBOLS[signIndex]} ${ZODIAC_SIGNS[signIndex].slice(0, 3)}`}
            </SvgText>
            <SvgText
              x={x + 94}
              y={y + 14}
              textAnchor="end"
              fontSize={8.5}
              fontWeight="700"
              fill={isChandrashtama ? colors.warning : isFavorable ? colors.success : colors.foreground}
              fillOpacity={isChandrashtama || isFavorable ? 1 : 0.5}
            >
              {`H${houseNum}${isChandrashtama ? " ⚠" : ""}`}
            </SvgText>

            <G transform={`translate(${x + 50}, ${y + 35})`}>
              {(planetsByHouse.get(houseNum) ?? []).map(({ planet, analytics: a }, pIdx) => (
                <G key={planet.name} transform={`translate(0, ${pIdx * 13})`}>
                  <TransitPlanetMarkNative planet={planet} analytics={a} colors={colors} fontSize={9} />
                </G>
              ))}
            </G>
          </G>
        );
      })}

      <Rect x={100} y={100} width={200} height={200} fill="rgba(0,0,0,0.15)" stroke={colors.border} strokeWidth={0.8} />
      <SvgText x={200} y={190} textAnchor="middle" fontSize={12} fontWeight="700" fill={colors.foreground} fillOpacity={0.8}>
        CoffeeWithAstro
      </SvgText>
      <SvgText x={200} y={210} textAnchor="middle" fontSize={10} fontWeight="600" fill={colors.accent}>
        {viewMode === "lagna" ? "Lagna Gochar" : "Chandra Gochar"}
      </SvgText>
    </Svg>
  );
}
