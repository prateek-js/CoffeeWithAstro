"use client";

import { useMemo, useState } from "react";
import { NorthIndianChart } from "@/components/chart/NorthIndianChart";
import { SouthIndianChart } from "@/components/chart/SouthIndianChart";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { PublicPlanet } from "@/lib/public-chart";
import { NAKSHATRAS, ZODIAC_SIGNS } from "@/lib/moon-transit-engine";
import type { ChartPlanet } from "@/types/chart";

export interface PublicChartDetail {
  id: string;
  label: string;
  birthYear: number;
  placeCity: string;
  ascSignIndex: number;
  moonSignIndex: number;
  moonNakshatraIndex: number;
  birthMahadashaLord: string;
  mine: boolean;
  planets: PublicPlanet[];
}

export function PublicChartView({ chart }: { chart: PublicChartDetail }) {
  const [orientation, setOrientation] = useState<"north" | "south">("north");
  const planets = useMemo<ChartPlanet[]>(() => chart.planets.map((planet, index) => ({
    planet_id: index,
    name: planet.name,
    // Renderer-only layout values. Research responses never contain these numbers,
    // and precision-bearing hover is disabled below so they are never presented as real degrees.
    longitude: planet.signIndex * 30 + 15,
    sign_index: planet.signIndex,
    sign_name: ZODIAC_SIGNS[planet.signIndex],
    degree_in_sign: 15,
    nakshatra_index: planet.nakshatraIndex,
    nakshatra_name: NAKSHATRAS[planet.nakshatraIndex].name,
    pada: planet.pada,
    retrograde: planet.retrograde,
    speed: 0,
    house_number: planet.house,
  })), [chart.planets]);

  const renderer = orientation === "north"
    ? <NorthIndianChart planets={planets} ascSignIndex={chart.ascSignIndex} showPlanetHoverDetails={false} />
    : <SouthIndianChart planets={planets} ascSignIndex={chart.ascSignIndex} showPlanetHoverDetails={false} />;

  return (
    <section className="flex flex-col gap-6" aria-label={`${chart.label} public research chart`}>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-serif text-2xl font-semibold">{chart.label}</h2>
        {chart.mine ? <Badge variant="primary">Yours</Badge> : null}
      </div>
      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        <div className="rounded-lg border border-border bg-surface p-3"><dt className="text-foreground/60">Birth year</dt><dd className="mt-1 font-medium">{chart.birthYear}</dd></div>
        <div className="rounded-lg border border-border bg-surface p-3"><dt className="text-foreground/60">City</dt><dd className="mt-1 font-medium">{chart.placeCity}</dd></div>
        <div className="rounded-lg border border-border bg-surface p-3"><dt className="text-foreground/60">Birth period</dt><dd className="mt-1 font-medium">Birth Mahadasha: {chart.birthMahadashaLord}</dd></div>
      </dl>
      <div className="flex gap-2" aria-label="Public chart style">
        <Button type="button" variant={orientation === "north" ? "primary" : "outline"} onClick={() => setOrientation("north")}>North Indian</Button>
        <Button type="button" variant={orientation === "south" ? "primary" : "outline"} onClick={() => setOrientation("south")}>South Indian</Button>
      </div>
      <div className="mx-auto aspect-square w-full max-w-md">{renderer}</div>
      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full min-w-[560px] text-left text-sm">
          <caption className="px-4 py-3 text-left font-serif text-lg">Reduced planet placements</caption>
          <thead className="border-b border-border bg-surface-muted text-xs text-foreground/70">
            <tr><th className="px-3 py-2">Planet</th><th className="px-3 py-2">Sign</th><th className="px-3 py-2">House</th><th className="px-3 py-2">Nakshatra</th><th className="px-3 py-2">Pada</th><th className="px-3 py-2">Retrograde</th></tr>
          </thead>
          <tbody>
            {chart.planets.map((planet) => (
              <tr key={planet.name} className="border-b border-border/60 last:border-0">
                <th className="px-3 py-2" scope="row">{planet.name}</th>
                <td className="px-3 py-2">{ZODIAC_SIGNS[planet.signIndex]}</td>
                <td className="px-3 py-2">{planet.house}</td>
                <td className="px-3 py-2">{NAKSHATRAS[planet.nakshatraIndex].name}</td>
                <td className="px-3 py-2">{planet.pada}</td>
                <td className="px-3 py-2" aria-label={planet.retrograde ? "Retrograde" : "Direct"}>{planet.retrograde ? "℞" : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
