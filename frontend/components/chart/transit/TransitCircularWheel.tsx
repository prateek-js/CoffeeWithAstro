import { NAKSHATRAS, ZODIAC_SIGNS, ZODIAC_SYMBOLS } from "@/lib/moon-transit-engine";
import {
  SHUBHA_HOUSES,
  anchorSignIndex,
  describeArc,
  describePlanetMark,
  houseInLens,
  polarToCartesian,
  type TransitRenderProps,
} from "@/components/chart/transit/geometry";

/** Circular zodiac wheel (400x400): sign ring, 27-nakshatra ring, house ring, planets on orbits. */
export function TransitCircularWheel({
  viewMode,
  baselines,
  planets,
  moon,
  analytics,
  chandrashtamaHouse,
  onSelectHouse,
  compact = false,
}: TransitRenderProps) {
  const anchor = anchorSignIndex(viewMode, baselines);
  const moonHouse = houseInLens(analytics.moon, viewMode);

  const cx = 200;
  const cy = 200;
  const rOuter = compact ? 180 : 190;
  const rSignsInner = compact ? 148 : 155;
  const rNakshatraInner = compact ? 122 : 126;
  const rHousesInner = compact ? 76 : 80;

  return (
    <svg
      viewBox="0 0 400 400"
      data-testid="transit-chart-circular"
      className={`w-full ${compact ? "max-w-[460px]" : "max-w-[620px]"} aspect-square text-foreground select-none mx-auto`}
    >
      {/* Background cosmic sphere */}
      <circle cx={cx} cy={cy} r={rOuter} className="fill-surface/40 stroke-border stroke-1" />

      {/* 12 Signs Outer Ring */}
      {ZODIAC_SIGNS.map((sign, idx) => {
        const startAngle = idx * 30;
        const endAngle = (idx + 1) * 30;
        const midAngle = idx * 30 + 15;
        const signSymbol = ZODIAC_SYMBOLS[idx];

        const houseNum = ((idx - anchor + 12) % 12) + 1;
        const isCurrentMoonSign = moon.signIndex === idx;
        const isChandrashtamaSign = houseNum === chandrashtamaHouse;
        const isFavorableSign = SHUBHA_HOUSES.includes(houseNum);

        let signFill = "transparent";
        if (isCurrentMoonSign) {
          signFill = isChandrashtamaSign
            ? "rgba(245, 158, 11, 0.28)"
            : "rgba(217, 119, 6, 0.22)";
        } else if (isChandrashtamaSign) {
          signFill = "rgba(239, 68, 68, 0.12)";
        } else if (isFavorableSign) {
          signFill = "rgba(16, 185, 129, 0.08)";
        }

        const labelPos = polarToCartesian(cx, cy, (rOuter + rSignsInner) / 2, midAngle);

        return (
          <g key={`circ-sign-${idx}`} onClick={() => onSelectHouse(houseNum)} className="cursor-pointer">
            <path
              d={describeArc(cx, cy, rSignsInner, rOuter, startAngle, endAngle)}
              fill={signFill}
              stroke="currentColor"
              strokeWidth={0.7}
              className="stroke-border"
            />
            <text
              x={labelPos.x}
              y={labelPos.y + 3.5}
              textAnchor="middle"
              className="text-[11.5px] font-bold fill-foreground"
            >
              {signSymbol} <tspan className="text-[8px] font-mono font-bold">{sign.slice(0, 3)}</tspan>
            </text>
          </g>
        );
      })}

      {/* 27 Nakshatra Inner Ring */}
      {NAKSHATRAS.map((nak, idx) => {
        const nakSpan = 360 / 27;
        const startAngle = idx * nakSpan;
        const endAngle = (idx + 1) * nakSpan;
        const midAngle = idx * nakSpan + nakSpan / 2;
        const isCurrentMoonNak = moon.nakshatraIndex === idx;

        const labelPos = polarToCartesian(cx, cy, (rSignsInner + rNakshatraInner) / 2, midAngle);

        return (
          <g key={`circ-nak-${idx}`}>
            <path
              d={describeArc(cx, cy, rNakshatraInner, rSignsInner, startAngle, endAngle)}
              fill={isCurrentMoonNak ? "rgba(245, 158, 11, 0.25)" : "transparent"}
              stroke="currentColor"
              strokeWidth={0.5}
              className="stroke-border/70"
            />
            <text
              x={labelPos.x}
              y={labelPos.y + 2.5}
              textAnchor="middle"
              className={`text-[7px] font-bold font-mono select-none ${
                isCurrentMoonNak ? "fill-amber-300" : "fill-foreground/70"
              }`}
            >
              {nak.name.slice(0, 3)}
            </text>
          </g>
        );
      })}

      {/* 12 House Sectors */}
      {Array.from({ length: 12 }, (_, hIdx) => {
        const houseNum = hIdx + 1;
        const signIdx = (anchor + hIdx) % 12;
        const startAngle = signIdx * 30;
        const endAngle = (signIdx + 1) * 30;
        const midAngle = signIdx * 30 + 15;
        const isCurrentMoonHouse = moonHouse === houseNum;
        const isChandrashtamaHouse = houseNum === chandrashtamaHouse;
        const isFavorableHouse = SHUBHA_HOUSES.includes(houseNum);

        let houseFill = "transparent";
        if (isCurrentMoonHouse) {
          houseFill = isChandrashtamaHouse
            ? "rgba(245, 158, 11, 0.3)"
            : "rgba(217, 119, 6, 0.25)";
        } else if (isChandrashtamaHouse) {
          houseFill = "rgba(239, 68, 68, 0.12)";
        } else if (isFavorableHouse) {
          houseFill = "rgba(16, 185, 129, 0.08)";
        }

        const labelPos = polarToCartesian(cx, cy, (rNakshatraInner + rHousesInner) / 2, midAngle);

        return (
          <g key={`circ-house-${houseNum}`} onClick={() => onSelectHouse(houseNum)} className="cursor-pointer">
            <path
              d={describeArc(cx, cy, rHousesInner, rNakshatraInner, startAngle, endAngle)}
              fill={houseFill}
              stroke="currentColor"
              strokeWidth={0.5}
              className="stroke-border/60"
            />
            <text
              x={labelPos.x}
              y={labelPos.y + 3}
              textAnchor="middle"
              className={`text-[9.5px] font-mono font-extrabold select-none ${
                isChandrashtamaHouse
                  ? "fill-amber-400"
                  : isFavorableHouse
                  ? "fill-emerald-400"
                  : "fill-foreground/75"
              }`}
            >
              H{houseNum}
            </text>
          </g>
        );
      })}

      {/* Center Disc with Cosmic Symbol */}
      <circle cx={cx} cy={cy} r={rHousesInner} className="fill-surface stroke-border stroke-1" />
      <circle cx={cx} cy={cy} r={rHousesInner - 15} className="fill-surface-muted/40 stroke-primary/30 stroke-1 stroke-dasharray-2" />
      <text x={cx} y={cy - 6} textAnchor="middle" className="text-[10px] font-serif font-bold fill-foreground/80">
        Chandra
      </text>
      <text x={cx} y={cy + 8} textAnchor="middle" className="text-[7px] font-mono fill-accent font-semibold">
        {moon.degreeFormatted}
      </text>

      {/* Transiting planets along the continuous orbit */}
      {planets.map((planet, pIdx) => {
        const a = analytics[planet.name.toLowerCase() as keyof typeof analytics];
        const isMoon = planet.name === "Moon";
        const planetAngle = planet.longitude;
        const orbitR = isMoon ? rNakshatraInner - 8 : rHousesInner + 18 + (pIdx % 3) * 12;
        const pos = polarToCartesian(cx, cy, orbitR, planetAngle);

        return (
          <g key={`circ-planet-${planet.name}`} data-testid={`chart-mark-${a.key}`}>
            <title>{describePlanetMark(a)}</title>
            {isMoon && (
              <line
                x1={cx}
                y1={cy}
                x2={polarToCartesian(cx, cy, rOuter, planetAngle).x}
                y2={polarToCartesian(cx, cy, rOuter, planetAngle).y}
                stroke="#f59e0b"
                strokeWidth={1}
                strokeDasharray="2,2"
                opacity={0.6}
              />
            )}
            {a.dashaRole && (
              <circle
                cx={pos.x}
                cy={pos.y}
                r={isMoon ? 14 : 9}
                data-testid={`dasha-glow-${a.key}`}
                className="fill-primary/20 stroke-primary/60 stroke-1"
              />
            )}
            {isMoon ? (
              <>
                <circle cx={pos.x} cy={pos.y} r={10} className="fill-amber-500/30 animate-pulse stroke-accent stroke-1" />
                <circle cx={pos.x} cy={pos.y} r={6} className="fill-amber-400" />
                <text x={pos.x} y={pos.y + 2.5} textAnchor="middle" className="text-[7px] font-bold fill-black">
                  ☽
                </text>
              </>
            ) : (
              <>
                <circle cx={pos.x} cy={pos.y} r={4.5} className="fill-surface stroke-border stroke-1" />
                <text x={pos.x} y={pos.y + 2.5} textAnchor="middle" className="text-[6.5px] font-mono fill-foreground/90 font-medium">
                  {planet.name.slice(0, 2)}
                </text>
              </>
            )}
            {a.bavScore !== null && (
              <text x={pos.x + 7} y={pos.y - 4} className="text-[6.5px] font-bold fill-accent">
                {a.bavScore}
              </text>
            )}
            {a.vedha.isBlocked && (
              <text x={pos.x + 7} y={pos.y + 7} className="text-[6px] font-bold fill-danger">
                ✕V
              </text>
            )}
            {a.dashaRole && (
              <text x={pos.x} y={pos.y + (isMoon ? 20 : 15)} textAnchor="middle" className="text-[5.5px] font-bold fill-primary">
                {a.dashaRole === "maha" ? "MD" : "AD"}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
