import { ZODIAC_SYMBOLS } from "@/lib/moon-transit-engine";
import {
  NORTH_HOUSE_COORDS,
  SHUBHA_HOUSES,
  anchorSignIndex,
  groupPlanetsByHouse,
  houseInLens,
  type TransitRenderProps,
} from "@/components/chart/transit/geometry";
import { TransitPlanetMark } from "@/components/chart/transit/TransitPlanetMark";

/** North Indian diamond (300x300): houses fixed, signs rotate so House 1 sits on the lens anchor. */
export function TransitNorthChart({
  viewMode,
  baselines,
  planets,
  analytics,
  inspectedHouse,
  chandrashtamaHouse,
  onSelectHouse,
  compact = false,
}: TransitRenderProps) {
  const anchor = anchorSignIndex(viewMode, baselines);
  const moonHouse = houseInLens(analytics.moon, viewMode);
  const planetsByHouse = groupPlanetsByHouse(planets, analytics, viewMode);

  return (
    <svg
      viewBox="0 0 300 300"
      data-testid="transit-chart-north"
      className={`w-full ${compact ? "max-w-[360px]" : "max-w-[620px]"} aspect-square text-foreground select-none mx-auto`}
    >
      <rect x={0} y={0} width={300} height={300} fill="none" stroke="currentColor" strokeWidth={1.2} className="stroke-border" />
      <polygon points="150,0 300,150 150,300 0,150" fill="none" stroke="currentColor" strokeWidth={1} className="stroke-border" />
      <line x1={0} y1={0} x2={300} y2={300} stroke="currentColor" strokeWidth={0.8} className="stroke-border" />
      <line x1={300} y1={0} x2={0} y2={300} stroke="currentColor" strokeWidth={0.8} className="stroke-border" />

      {Array.from({ length: 12 }, (_, i) => i + 1).map((houseNum) => {
        const coords = NORTH_HOUSE_COORDS[houseNum];
        const signIdx = (anchor + houseNum - 1) % 12;
        const signSymbol = ZODIAC_SYMBOLS[signIdx];
        const isCurrentMoonHouse = moonHouse === houseNum;
        const isInspected = inspectedHouse === houseNum;
        const isChandrashtamaHouse = houseNum === chandrashtamaHouse;
        const isFavorableHouse = SHUBHA_HOUSES.includes(houseNum);
        const planetsInHouse = planetsByHouse.get(houseNum) ?? [];

        let houseFill = "transparent";
        if (isCurrentMoonHouse) {
          houseFill = isChandrashtamaHouse ? "rgba(245, 158, 11, 0.28)" : "rgba(217, 119, 6, 0.22)";
        } else if (isChandrashtamaHouse) {
          houseFill = "rgba(239, 68, 68, 0.12)";
        } else if (isFavorableHouse) {
          houseFill = "rgba(16, 185, 129, 0.08)";
        }

        if (isInspected) houseFill = "rgba(245, 158, 11, 0.35)";

        return (
          <g
            key={`north-house-${houseNum}`}
            data-testid={`transit-north-house-${houseNum}`}
            onClick={() => onSelectHouse(houseNum)}
            className="cursor-pointer transition-all duration-200"
          >
            <polygon
              points={coords.points}
              fill={houseFill}
              stroke={isCurrentMoonHouse ? "#f59e0b" : "none"}
              strokeWidth={isCurrentMoonHouse ? 1.5 : 0}
            />
            <text x={coords.labelX} y={coords.labelY - 14} textAnchor="middle" className="text-[10px] font-bold font-mono fill-foreground/75 select-none">
              {signSymbol} {signIdx + 1}
            </text>
            <text
              x={coords.labelX}
              y={coords.labelY - 24}
              textAnchor="middle"
              className={`text-[8.5px] font-bold uppercase select-none ${
                isChandrashtamaHouse ? "fill-amber-400 font-extrabold" : isFavorableHouse ? "fill-emerald-400 font-bold" : "fill-foreground/50"
              }`}
            >
              H{houseNum} {isChandrashtamaHouse ? "⚠️" : ""}
            </text>

            {planetsInHouse.map(({ planet, analytics: a }, pIdx) => (
              <g key={planet.name} transform={`translate(${coords.labelX}, ${coords.labelY + pIdx * 12})`}>
                <TransitPlanetMark planet={planet} analytics={a} />
              </g>
            ))}
          </g>
        );
      })}
    </svg>
  );
}
