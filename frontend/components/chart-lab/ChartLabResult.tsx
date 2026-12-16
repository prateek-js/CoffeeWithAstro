"use client";

import { useState } from "react";
import { NorthIndianChart } from "@/components/chart/NorthIndianChart";
import { SouthIndianChart } from "@/components/chart/SouthIndianChart";
import { Button } from "@/components/ui/Button";
import { labelsFor } from "@/lib/chart-lab/labels";
import type { DashaSummary } from "@/lib/chart-lab/vimshottari";
import { ZODIAC_SIGNS } from "@/lib/moon-transit-engine";
import type { UserProfile } from "@/lib/user-profile";
import type { ChartPlanet } from "@/types/chart";

export interface ChartLabResultProps {
  planets: ChartPlanet[];
  ascSignIndex: number | null;
  dasha: DashaSummary | null;
  dashaHint?: string;
  unplaced?: string[];
  profile: UserProfile;
}

export function ChartLabResult({
  planets,
  ascSignIndex,
  dasha,
  dashaHint,
  unplaced = [],
  profile,
}: ChartLabResultProps) {
  const [orientation, setOrientation] = useState<"north" | "south">("north");
  const labels = labelsFor(profile);
  const moon = planets.find((planet) => planet.name === "Moon");
  const chart = orientation === "north"
    ? <NorthIndianChart planets={planets} ascSignIndex={ascSignIndex} />
    : <SouthIndianChart planets={planets} ascSignIndex={ascSignIndex} />;

  return (
    <section aria-label="Chart result" data-testid="chart-lab-result" className="flex flex-col gap-6">
      <div className="flex gap-2" aria-label="Chart style">
        <Button
          type="button"
          variant={orientation === "north" ? "primary" : "outline"}
          onClick={() => setOrientation("north")}
          aria-pressed={orientation === "north"}
        >
          North Indian
        </Button>
        <Button
          type="button"
          variant={orientation === "south" ? "primary" : "outline"}
          onClick={() => setOrientation("south")}
          aria-pressed={orientation === "south"}
        >
          South Indian
        </Button>
      </div>

      <div className="mx-auto aspect-square w-full max-w-md">{chart}</div>

      <dl className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-surface p-4">
          <dt className="text-xs font-semibold text-foreground/65">{labels.ascendant}</dt>
          <dd data-testid="chart-ascendant-sign" className="mt-1 font-serif text-lg text-foreground">
            {ascSignIndex === null ? "Not set" : ZODIAC_SIGNS[ascSignIndex]}
          </dd>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <dt className="text-xs font-semibold text-foreground/65">{labels.moonSign}</dt>
          <dd className="mt-1 font-serif text-lg text-foreground">
            {moon?.sign_name ?? "Not placed"}
            {moon ? ` · ${moon.nakshatra_name} (Pada ${moon.pada})` : ""}
          </dd>
        </div>
      </dl>

      {planets.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="px-4 py-3 text-left font-serif text-lg font-semibold">Planet placements</caption>
            <thead className="border-b border-border bg-surface-muted text-xs text-foreground/70">
              <tr>
                <th className="px-3 py-2" scope="col">Planet</th>
                <th className="px-3 py-2" scope="col">Sign</th>
                <th className="px-3 py-2" scope="col">House</th>
                <th className="px-3 py-2" scope="col">Nakshatra</th>
                <th className="px-3 py-2" scope="col">Pada</th>
                <th className="px-3 py-2" scope="col">{labels.retrograde}</th>
              </tr>
            </thead>
            <tbody>
              {planets.map((planet) => (
                <tr key={`${planet.planet_id}-${planet.name}`} className="border-b border-border/60 last:border-0">
                  <th className="px-3 py-2 font-medium" scope="row">{planet.name}</th>
                  <td className="px-3 py-2">{planet.sign_name}</td>
                  <td className="px-3 py-2">{(planet.precision?.house ?? true) ? labels.house(planet.house_number) : "—"}</td>
                  <td className="px-3 py-2">{(planet.precision?.nakshatra ?? true) ? planet.nakshatra_name : "—"}</td>
                  <td className="px-3 py-2">{(planet.precision?.nakshatra ?? true) ? planet.pada : "—"}</td>
                  <td className="px-3 py-2" aria-label={planet.retrograde ? labels.retrograde : "Direct"}>
                    {planet.retrograde ? "℞" : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-foreground/70">No placed planets yet.</p>
      )}

      <section className="rounded-xl border border-border bg-surface p-4" aria-labelledby="chart-lab-dasha-heading">
        <h3 id="chart-lab-dasha-heading" className="font-serif text-lg font-semibold">{labels.dasha}</h3>
        {dasha ? (
          <div className="mt-3 flex flex-col gap-3 text-sm">
            <p>
              Starting Mahadasha: <strong>{dasha.startLord}</strong> · balance {dasha.balanceYears.toFixed(2)} years
              {dasha.approximate ? " (approximate)" : ""}
            </p>
            <ol className="grid gap-2 sm:grid-cols-3">
              {dasha.sequence.map((period) => (
                <li key={period.lord} className="rounded-lg bg-surface-muted px-3 py-2">
                  {period.lord} · {period.years} years
                </li>
              ))}
            </ol>
          </div>
        ) : dashaHint ? (
          <p className="mt-2 text-sm text-foreground/70">{dashaHint}</p>
        ) : null}
      </section>

      {unplaced.length > 0 ? (
        <p className="text-sm text-foreground/70">Not placed yet: {unplaced.join(", ")}</p>
      ) : null}
    </section>
  );
}
