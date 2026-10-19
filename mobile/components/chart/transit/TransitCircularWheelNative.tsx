import Svg, { Circle, G, Line, Path, Text as SvgText } from "react-native-svg";

import { NAKSHATRAS, ZODIAC_SIGNS, ZODIAC_SYMBOLS } from "@/lib/moon-transit-engine";
import type { ThemeColors } from "@/lib/theme";

import {
  SHUBHA_HOUSES,
  anchorSignIndex,
  describeArc,
  describePlanetMark,
  houseInLens,
  polarToCartesian,
  type TransitRenderProps,
} from "./geometry";

type NativeRenderProps = TransitRenderProps & { colors: ThemeColors };

/** Circular zodiac wheel (400x400): sign ring, 27-nakshatra ring, house ring, planets on orbits. */
export function TransitCircularWheelNative({
  viewMode,
  baselines,
  planets,
  moon,
  analytics,
  chandrashtamaHouse,
  onSelectHouse,
  colors,
}: NativeRenderProps) {
  const anchor = anchorSignIndex(viewMode, baselines);
  const moonHouse = houseInLens(analytics.moon, viewMode);

  const cx = 200;
  const cy = 200;
  const rOuter = 190;
  const rSignsInner = 155;
  const rNakshatraInner = 126;
  const rHousesInner = 80;

  return (
    <Svg viewBox="0 0 400 400" width="100%" height="100%" testID="transit-chart-circular">
      <Circle cx={cx} cy={cy} r={rOuter} fill={colors.surface} fillOpacity={0.4} stroke={colors.border} strokeWidth={1} />

      {ZODIAC_SIGNS.map((sign, idx) => {
        const houseNum = ((idx - anchor + 12) % 12) + 1;
        const isCurrentMoonSign = moon.signIndex === idx;
        const isChandrashtama = houseNum === chandrashtamaHouse;
        const isFavorable = SHUBHA_HOUSES.includes(houseNum);

        let fill = "transparent";
        if (isCurrentMoonSign) {
          fill = isChandrashtama ? "rgba(245, 158, 11, 0.28)" : "rgba(217, 119, 6, 0.22)";
        } else if (isChandrashtama) {
          fill = "rgba(239, 68, 68, 0.12)";
        } else if (isFavorable) {
          fill = "rgba(16, 185, 129, 0.08)";
        }

        const label = polarToCartesian(cx, cy, (rOuter + rSignsInner) / 2, idx * 30 + 15);
        return (
          <G key={`circ-sign-${idx}`} onPress={() => onSelectHouse(houseNum)}>
            <Path d={describeArc(cx, cy, rSignsInner, rOuter, idx * 30, (idx + 1) * 30)} fill={fill} stroke={colors.border} strokeWidth={0.7} />
            <SvgText x={label.x} y={label.y + 3.5} textAnchor="middle" fontSize={11.5} fontWeight="700" fill={colors.foreground}>
              {`${ZODIAC_SYMBOLS[idx]} ${sign.slice(0, 3)}`}
            </SvgText>
          </G>
        );
      })}

      {NAKSHATRAS.map((nak, idx) => {
        const span = 360 / 27;
        const isCurrentMoonNak = moon.nakshatraIndex === idx;
        const label = polarToCartesian(cx, cy, (rSignsInner + rNakshatraInner) / 2, idx * span + span / 2);
        return (
          <G key={`circ-nak-${idx}`}>
            <Path
              d={describeArc(cx, cy, rNakshatraInner, rSignsInner, idx * span, (idx + 1) * span)}
              fill={isCurrentMoonNak ? "rgba(245, 158, 11, 0.25)" : "transparent"}
              stroke={colors.border}
              strokeOpacity={0.7}
              strokeWidth={0.5}
            />
            <SvgText
              x={label.x}
              y={label.y + 2.5}
              textAnchor="middle"
              fontSize={7}
              fontWeight="700"
              fill={isCurrentMoonNak ? colors.warning : colors.foreground}
              fillOpacity={isCurrentMoonNak ? 1 : 0.7}
            >
              {nak.name.slice(0, 3)}
            </SvgText>
          </G>
        );
      })}

      {Array.from({ length: 12 }, (_, hIdx) => {
        const houseNum = hIdx + 1;
        const signIdx = (anchor + hIdx) % 12;
        const isCurrentMoonHouse = moonHouse === houseNum;
        const isChandrashtama = houseNum === chandrashtamaHouse;
        const isFavorable = SHUBHA_HOUSES.includes(houseNum);

        let fill = "transparent";
        if (isCurrentMoonHouse) {
          fill = isChandrashtama ? "rgba(245, 158, 11, 0.3)" : "rgba(217, 119, 6, 0.25)";
        } else if (isChandrashtama) {
          fill = "rgba(239, 68, 68, 0.12)";
        } else if (isFavorable) {
          fill = "rgba(16, 185, 129, 0.08)";
        }

        const label = polarToCartesian(cx, cy, (rNakshatraInner + rHousesInner) / 2, signIdx * 30 + 15);
        return (
          <G key={`circ-house-${houseNum}`} onPress={() => onSelectHouse(houseNum)}>
            <Path
              d={describeArc(cx, cy, rHousesInner, rNakshatraInner, signIdx * 30, (signIdx + 1) * 30)}
              fill={fill}
              stroke={colors.border}
              strokeOpacity={0.6}
              strokeWidth={0.5}
            />
            <SvgText
              x={label.x}
              y={label.y + 3}
              textAnchor="middle"
              fontSize={9.5}
              fontWeight="800"
              fill={isChandrashtama ? colors.warning : isFavorable ? colors.success : colors.foreground}
              fillOpacity={isChandrashtama || isFavorable ? 1 : 0.75}
            >
              {`H${houseNum}`}
            </SvgText>
          </G>
        );
      })}

      <Circle cx={cx} cy={cy} r={rHousesInner} fill={colors.surface} stroke={colors.border} strokeWidth={1} />
      <SvgText x={cx} y={cy - 6} textAnchor="middle" fontSize={10} fontWeight="700" fill={colors.foreground} fillOpacity={0.8}>
        Chandra
      </SvgText>
      <SvgText x={cx} y={cy + 8} textAnchor="middle" fontSize={7} fontWeight="600" fill={colors.accent}>
        {moon.degreeFormatted}
      </SvgText>

      {planets.map((planet, pIdx) => {
        const a = analytics[planet.name.toLowerCase() as keyof typeof analytics];
        if (!a) return null;
        const isMoon = planet.name === "Moon";
        const orbitR = isMoon ? rNakshatraInner - 8 : rHousesInner + 18 + (pIdx % 3) * 12;
        const pos = polarToCartesian(cx, cy, orbitR, planet.longitude);
        const rim = polarToCartesian(cx, cy, rOuter, planet.longitude);

        return (
          <G key={`circ-planet-${planet.name}`} testID={`chart-mark-${a.key}`} accessibilityLabel={describePlanetMark(a)}>
            {isMoon && (
              <Line x1={cx} y1={cy} x2={rim.x} y2={rim.y} stroke={colors.accent} strokeWidth={1} strokeDasharray="2,2" opacity={0.6} />
            )}
            {a.dashaRole && (
              <Circle
                cx={pos.x}
                cy={pos.y}
                r={isMoon ? 14 : 9}
                fill={colors.primary}
                fillOpacity={0.2}
                stroke={colors.primary}
                strokeOpacity={0.6}
                strokeWidth={1}
                testID={`dasha-glow-${a.key}`}
              />
            )}
            {isMoon ? (
              <>
                <Circle cx={pos.x} cy={pos.y} r={10} fill={colors.accent} fillOpacity={0.3} stroke={colors.accent} strokeWidth={1} />
                <Circle cx={pos.x} cy={pos.y} r={6} fill={colors.accent} />
                <SvgText x={pos.x} y={pos.y + 2.5} textAnchor="middle" fontSize={7} fontWeight="700" fill={colors.background}>
                  ☽
                </SvgText>
              </>
            ) : (
              <>
                <Circle cx={pos.x} cy={pos.y} r={4.5} fill={colors.surface} stroke={colors.border} strokeWidth={1} />
                <SvgText x={pos.x} y={pos.y + 2.5} textAnchor="middle" fontSize={6.5} fontWeight="500" fill={colors.foreground}>
                  {planet.name.slice(0, 2)}
                </SvgText>
              </>
            )}
            {a.bavScore !== null && (
              <SvgText x={pos.x + 7} y={pos.y - 4} fontSize={6.5} fontWeight="700" fill={colors.accent}>
                {a.bavScore}
              </SvgText>
            )}
            {a.vedha.isBlocked && (
              <SvgText x={pos.x + 7} y={pos.y + 7} fontSize={6} fontWeight="700" fill={colors.danger}>
                ✕V
              </SvgText>
            )}
            {a.dashaRole && (
              <SvgText x={pos.x} y={pos.y + (isMoon ? 20 : 15)} textAnchor="middle" fontSize={5.5} fontWeight="700" fill={colors.primary}>
                {a.dashaRole === "maha" ? "MD" : "AD"}
              </SvgText>
            )}
          </G>
        );
      })}
    </Svg>
  );
}
