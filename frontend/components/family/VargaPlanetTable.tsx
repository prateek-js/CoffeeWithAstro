import { GlassCard } from "@/components/ui/GlassCard";
import { isPlanetRetrograde } from "@/lib/planet-status";
import type { ChartPlanet } from "@/types/chart";

export interface VargaPlanetTableProps {
  planets: ChartPlanet[];
  title: string;
}

/**
 * Sign and house of every planet in a divisional chart. Degrees, nakshatras
 * and combustion are deliberately left out: the backend places each varga
 * planet at the start of its varga sign, so those values would be invented.
 */
export function VargaPlanetTable({ planets, title }: VargaPlanetTableProps) {
  const ordered = [
    ...planets.filter((planet) => planet.name === "Ascendant"),
    ...planets.filter((planet) => planet.name !== "Ascendant"),
  ];

  return (
    <GlassCard className="!p-4" data-testid="varga-planet-table">
      <h3 className="mb-3 font-serif text-base font-medium text-foreground">{title}</h3>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wider text-foreground/50">
            <th scope="col" className="pb-2 pr-3 font-medium">Planet</th>
            <th scope="col" className="pb-2 pr-3 font-medium">Sign</th>
            <th scope="col" className="pb-2 pr-3 font-medium">House</th>
            <th scope="col" className="pb-2 font-medium">Notes</th>
          </tr>
        </thead>
        <tbody>
          {ordered.map((planet) => (
            <tr key={planet.name} data-testid={`varga-row-${planet.name}`} className="border-t border-border/40">
              <th scope="row" className="py-2 pr-3 text-left font-serif font-medium text-primary whitespace-nowrap">
                {planet.name}
              </th>
              <td className="py-2 pr-3 whitespace-nowrap">{planet.sign_name}</td>
              <td className="py-2 pr-3 font-mono">{planet.house_number}</td>
              <td className="py-2 text-xs text-foreground/70">
                {[
                  isPlanetRetrograde(planet) ? "Retrograde" : null,
                  planet.dignity && planet.dignity !== "neutral" ? planet.dignity : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </GlassCard>
  );
}
