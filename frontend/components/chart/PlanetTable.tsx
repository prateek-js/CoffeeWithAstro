import { Card } from "@/components/ui/Card";
import type { ChartPlanet } from "@/types/chart";

/**
 * Tabular listing of every body's position: sign, degree within sign,
 * nakshatra, pada, and retrograde status. Lists all 13 bodies present in
 * `planets` (Sun through Ascendant, including Rahu/Ketu) in whatever order
 * the backend returned them.
 */
export interface PlanetTableProps {
  planets: ChartPlanet[];
}

export function PlanetTable({ planets }: PlanetTableProps) {
  const getDignityBadge = (dignity?: string) => {
    if (!dignity || dignity === "neutral") return null;
    
    let colorClasses = "";
    switch (dignity) {
      case "exalted":
        colorClasses = "bg-red-500/10 text-red-500 border-red-500/20";
        break;
      case "debilitated":
        colorClasses = "bg-slate-500/10 text-slate-400 border-slate-500/20";
        break;
      case "moolatrikona":
        colorClasses = "bg-purple-500/10 text-purple-400 border-purple-500/20";
        break;
      case "own":
        colorClasses = "bg-amber-500/10 text-amber-500 border-amber-500/20";
        break;
      default:
        return null;
    }
    
    return (
      <span className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium capitalize ${colorClasses}`}>
        {dignity}
      </span>
    );
  };

  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full text-left text-sm" data-testid="planet-table">
        <thead>
          <tr className="border-b border-border">
            <th className="px-4 py-2 font-medium">Planet</th>
            <th className="px-4 py-2 font-medium">Sign</th>
            <th className="px-4 py-2 font-medium">Degree</th>
            <th className="px-4 py-2 font-medium">Nakshatra</th>
            <th className="px-4 py-2 font-medium">Pada</th>
            <th className="px-4 py-2 font-medium">Retrograde</th>
            <th className="px-4 py-2 font-medium">Dignity</th>
          </tr>
        </thead>
        <tbody>
          {planets.map((planet) => (
            <tr
              key={planet.name}
              className="border-b border-border/60"
              data-testid={`planet-row-${planet.name}`}
            >
              <td className="px-4 py-2">{planet.name}</td>
              <td className="px-4 py-2">{planet.sign_name}</td>
              <td className="px-4 py-2">{planet.degree_in_sign.toFixed(2)}°</td>
              <td className="px-4 py-2">{planet.nakshatra_name}</td>
              <td className="px-4 py-2">{planet.pada}</td>
              <td className="px-4 py-2">{planet.retrograde ? "Yes" : "No"}</td>
              <td className="px-4 py-2">{getDignityBadge(planet.dignity)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
