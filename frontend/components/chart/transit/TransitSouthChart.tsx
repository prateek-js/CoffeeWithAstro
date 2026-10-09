import { ZODIAC_SIGNS, ZODIAC_SYMBOLS } from "@/lib/moon-transit-engine";
import {
  SHUBHA_HOUSES,
  SOUTH_SIGN_GRID,
  anchorSignIndex,
  groupPlanetsByHouse,
  houseInLens,
  type TransitRenderProps,
} from "@/components/chart/transit/geometry";
import { TransitPlanetMark } from "@/components/chart/transit/TransitPlanetMark";

/** South Indian grid (400x400): signs fixed in place, house numbers count from the lens anchor. */
export function TransitSouthChart({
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
      viewBox="0 0 400 400"
      data-testid="transit-chart-south"
      className={`w-full ${compact ? "max-w-[360px]" : "max-w-[620px]"} aspect-square text-foreground select-none mx-auto`}
    >
      <rect x={0} y={0} width={400} height={400} fill="none" stroke="currentColor" strokeWidth={1.2} className="stroke-border" />

      {SOUTH_SIGN_GRID.map(({ signIndex, col, row }) => {
        const x = col * 100;
        const y = row * 100;
        const signName = ZODIAC_SIGNS[signIndex];
        const signSymbol = ZODIAC_SYMBOLS[signIndex];
        const houseNum = ((signIndex - anchor + 12) % 12) + 1;
        const isCurrentMoonHouse = moonHouse === houseNum;
        const isInspected = inspectedHouse === houseNum;
        const isChandrashtamaHouse = houseNum === chandrashtamaHouse;
        const isFavorableHouse = SHUBHA_HOUSES.includes(houseNum);
        const planetsInHouse = planetsByHouse.get(houseNum) ?? [];

        let cellFill = "transparent";
        if (isCurrentMoonHouse) {
          cellFill = isChandrashtamaHouse ? "rgba(245, 158, 11, 0.28)" : "rgba(217, 119, 6, 0.22)";
        } else if (isChandrashtamaHouse) {
          cellFill = "rgba(239, 68, 68, 0.12)";
        } else if (isFavorableHouse) {
          cellFill = "rgba(16, 185, 129, 0.08)";
        }

        if (isInspected) cellFill = "rgba(245, 158, 11, 0.35)";

        return (
          <g key={`south-sign-${signIndex}`} data-testid={`transit-south-house-${houseNum}`} onClick={() => onSelectHouse(houseNum)} className="cursor-pointer">
            <rect
              x={x}
              y={y}
              width={100}
              height={100}
              fill={cellFill}
              stroke="currentColor"
              strokeWidth={0.8}
              className={isCurrentMoonHouse ? "stroke-accent stroke-2" : "stroke-border"}
            />
            <text x={x + 6} y={y + 14} className="text-[10px] font-bold font-mono fill-foreground/80">
              {signSymbol} {signName.slice(0, 3)}
            </text>
            <text
              x={x + 94}
              y={y + 14}
              textAnchor="end"
              className={`text-[8.5px] font-mono font-bold ${
                isChandrashtamaHouse ? "fill-amber-400 font-extrabold" : isFavorableHouse ? "fill-emerald-400 font-bold" : "fill-foreground/50"
              }`}
            >
              H{houseNum} {isChandrashtamaHouse ? "⚠️" : ""}
            </text>

            <g transform={`translate(${x + 50}, ${y + 35})`}>
              {planetsInHouse.map(({ planet, analytics: a }, pIdx) => (
                <g key={planet.name} transform={`translate(0, ${pIdx * 13})`}>
                  <TransitPlanetMark planet={planet} analytics={a} />
                </g>
              ))}
            </g>
          </g>
        );
      })}

      {/* Central Hollow Area */}
      <rect x={100} y={100} width={200} height={200} fill="rgba(0,0,0,0.15)" stroke="currentColor" strokeWidth={0.8} className="stroke-border" />
      <text x={200} y={190} textAnchor="middle" className="text-xs font-serif font-bold fill-foreground/80 tracking-wide">
        CoffeeWithAstro
      </text>
      <text x={200} y={210} textAnchor="middle" className="text-[10px] font-mono fill-accent font-semibold">
        {viewMode === "lagna" ? "Lagna Gochar" : "Chandra Gochar"}
      </text>
    </svg>
  );
}
