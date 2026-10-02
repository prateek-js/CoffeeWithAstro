import { GlassCard } from "@/components/ui/GlassCard";
import { isPlanetCombust, isPlanetRetrograde } from "@/lib/planet-status";
import type { ChartPlanet } from "@/types/chart";

export interface PlanetTableProps {
  planets: ChartPlanet[];
}

export function PlanetTable({ planets }: PlanetTableProps) {
  const getDignityBadge = (dignity?: string) => {
    if (!dignity || dignity === "neutral") return null;
    
    let colorClasses = "";
    switch (dignity) {
      case "exalted":
        colorClasses = "bg-success/20 text-success border-success/30";
        break;
      case "debilitated":
        colorClasses = "bg-danger/20 text-danger border-danger/30";
        break;
      case "moolatrikona":
        colorClasses = "bg-primary/20 text-primary border-primary/30";
        break;
      case "own":
        colorClasses = "bg-accent/20 text-accent border-accent/30";
        break;
      default:
        return null;
    }
    
    return (
      <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${colorClasses}`}>
        {dignity}
      </span>
    );
  };

  const getKarakaBadge = (charaKaraka?: string | null) => {
    if (!charaKaraka) return null;

    const colorClasses =
      charaKaraka === "Atmakaraka"
        ? "bg-warning/20 text-warning border-warning/30"
        : "bg-accent/20 text-accent border-accent/30";
    const label = charaKaraka === "Atmakaraka" ? "AK" : "AmK";

    return (
      <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${colorClasses}`}>
        {label}
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-serif text-xl font-medium tracking-tight">Planetary Positions</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {planets.map((planet) => (
          <GlassCard key={planet.name} className="flex flex-col gap-3 !p-4">
            <div className="flex items-center justify-between">
              <span className="font-serif text-lg font-medium text-primary">
                {planet.name}
              </span>
              <div className="flex items-center gap-2">
                {isPlanetRetrograde(planet) && (
                  <span className="inline-flex items-center rounded-full bg-danger/10 border border-danger/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-danger">
                    Retrograde
                  </span>
                )}
                {isPlanetCombust(planet, planets) && (
                  <span className="inline-flex items-center rounded-full bg-red-500/15 border border-red-500/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-500 dark:text-red-400">
                    Combust
                  </span>
                )}
                {getKarakaBadge(planet.chara_karaka)}
                {getDignityBadge(planet.dignity)}
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-y-2 text-sm">
              <div className="flex flex-col">
                <span className="text-xs text-foreground/50 uppercase tracking-wider">Sign</span>
                <span className="font-medium">{planet.sign_name}</span>
              </div>
              <div className="flex flex-col">
                <span className="text-xs text-foreground/50 uppercase tracking-wider">Degree</span>
                <span className="font-medium">{planet.degree_in_sign.toFixed(2)}°</span>
              </div>
              <div className="flex flex-col">
                <span className="text-xs text-foreground/50 uppercase tracking-wider">Nakshatra</span>
                <span className="font-medium">{planet.nakshatra_name}</span>
              </div>
              <div className="flex flex-col">
                <span className="text-xs text-foreground/50 uppercase tracking-wider">Pada</span>
                <span className="font-medium">{planet.pada}</span>
              </div>
            </div>
          </GlassCard>
        ))}
      </div>
    </div>
  );
}
