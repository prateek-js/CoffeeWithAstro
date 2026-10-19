import Svg, { G, Line, Polygon, Rect, Text as SvgText } from "react-native-svg";

import { ZODIAC_SYMBOLS } from "@/lib/moon-transit-engine";
import { withAlpha } from "@/components/ui/color";
import type { ThemeColors } from "@/lib/theme";

import {
  NORTH_HOUSE_COORDS,
  SHUBHA_HOUSES,
  anchorSignIndex,
  groupPlanetsByHouse,
  houseInLens,
  type TransitRenderProps,
} from "./geometry";
import { TransitPlanetMarkNative } from "./TransitPlanetMarkNative";

type NativeRenderProps = TransitRenderProps & { colors: ThemeColors };

/** North Indian diamond (300x300): houses fixed, signs rotate so House 1 sits on the lens anchor. */
export function TransitNorthChartNative({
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
    <Svg viewBox="0 0 300 300" width="100%" height="100%" testID="transit-chart-north">
      <Rect x={0} y={0} width={300} height={300} fill="none" stroke={colors.border} strokeWidth={1.2} />
      <Polygon points="150,0 300,150 150,300 0,150" fill="none" stroke={colors.border} strokeWidth={1} />
      <Line x1={0} y1={0} x2={300} y2={300} stroke={colors.border} strokeWidth={0.8} />
      <Line x1={300} y1={0} x2={0} y2={300} stroke={colors.border} strokeWidth={0.8} />

      {Array.from({ length: 12 }, (_, i) => i + 1).map((houseNum) => {
        const coords = NORTH_HOUSE_COORDS[houseNum];
        const signIdx = (anchor + houseNum - 1) % 12;
        const isCurrentMoonHouse = moonHouse === houseNum;
        const isChandrashtama = houseNum === chandrashtamaHouse;
        const isFavorable = SHUBHA_HOUSES.includes(houseNum);

        let fill = "transparent";
        if (isCurrentMoonHouse) {
          fill = isChandrashtama ? withAlpha(colors.accent, 0.28) : withAlpha(colors.primary, 0.22);
        } else if (isChandrashtama) {
          fill = withAlpha(colors.danger, 0.12);
        } else if (isFavorable) {
          fill = withAlpha(colors.success, 0.08);
        }
        if (inspectedHouse === houseNum) fill = withAlpha(colors.accent, 0.35);

        return (
          <G key={`north-house-${houseNum}`} onPress={() => onSelectHouse(houseNum)} testID={`transit-north-house-${houseNum}`}>
            <Polygon
              points={coords.points}
              fill={fill}
              stroke={isCurrentMoonHouse ? colors.accent : "none"}
              strokeWidth={isCurrentMoonHouse ? 1.5 : 0}
            />
            <SvgText x={coords.labelX} y={coords.labelY - 14} textAnchor="middle" fontSize={10} fontWeight="700" fill={colors.foreground} fillOpacity={0.75}>
              {`${ZODIAC_SYMBOLS[signIdx]} ${signIdx + 1}`}
            </SvgText>
            <SvgText
              x={coords.labelX}
              y={coords.labelY - 24}
              textAnchor="middle"
              fontSize={8.5}
              fontWeight="700"
              fill={isChandrashtama ? colors.warning : isFavorable ? colors.success : colors.foreground}
              fillOpacity={isChandrashtama || isFavorable ? 1 : 0.5}
            >
              {`H${houseNum}${isChandrashtama ? " ⚠" : ""}`}
            </SvgText>

            {(planetsByHouse.get(houseNum) ?? []).map(({ planet, analytics: a }, pIdx) => (
              <G key={planet.name} transform={`translate(${coords.labelX}, ${coords.labelY + pIdx * 12})`}>
                <TransitPlanetMarkNative planet={planet} analytics={a} colors={colors} fontSize={8.5} />
              </G>
            ))}
          </G>
        );
      })}
    </Svg>
  );
}
