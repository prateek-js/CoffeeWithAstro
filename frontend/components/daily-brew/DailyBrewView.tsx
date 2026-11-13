"use client";

import { RoastProfileCard } from "@/components/daily-brew/RoastProfileCard";
import { PanchangCard } from "@/components/daily-brew/PanchangCard";
import { EnergyBarometers } from "@/components/daily-brew/EnergyBarometers";
import { BrewRitualCard } from "@/components/daily-brew/BrewRitualCard";
import { Card } from "@/components/ui/Card";
import { CosmicBrewLoader } from "@/components/ui/CosmicBrewLoader";
import { GlassCard } from "@/components/ui/GlassCard";
import { useDailyBrew } from "@/hooks/useDailyBrew";
import { usePanchang } from "@/hooks/usePanchang";

/**
 * Client-side orchestrator for the Daily Brew page (plan.md Task 29): owns
 * the `useDailyBrew` data fetch and renders the hero roast-profile card, an
 * elemental-energy bar pair (Sun/Moon sign strength, a simple proportional
 * visualization derived from the same profile data — there is no separate
 * "elements" field on the backend response, so this reuses the roast/energy
 * split already returned), and the auspicious-hour callout. Loading and
 * error states are handled here, mirroring `ChartTabs`.
 */
export interface DailyBrewViewProps {
  kundliId: string;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function DailyBrewView({ kundliId }: DailyBrewViewProps) {
  const { brew, loading: brewLoading, error: brewError } = useDailyBrew(kundliId);
  const { panchang, loading: panchangLoading, error: panchangError } = usePanchang(kundliId);

  const loading = brewLoading || panchangLoading;

  return (
    <div data-spec-id="daily-brew" data-spec-label="Daily Brew" className="flex flex-col gap-6">
      {loading && (
        <GlassCard glow className="p-2">
          <CosmicBrewLoader
            title="Brewing Today's Cosmic Roast..."
            subtitle="Calculating daily panchang, planetary hora & lunar weather"
          />
        </GlassCard>
      )}
      {brewError && <p className="text-sm text-danger">{brewError}</p>}

      {!loading && !brewError && brew && (
        <div className="flex flex-col gap-6">
          <RoastProfileCard
            sunSign={brew.sun_sign}
            roastArchetype={brew.roast_archetype}
            flavorNotes={brew.flavor_notes}
            moonSign={brew.moon_sign}
            energyWeather={brew.energy_weather}
            planetaryGovernor={brew.planetary_governor}
            mahadashaLord={brew.mahadasha_lord}
            antardashaLord={brew.antardasha_lord}
          />

          {panchang ? (
            <>
              <PanchangCard
                tithi={panchang.tithi}
                tithiNum={panchang.tithi_num}
                nakshatra={panchang.nakshatra}
                nakshatraNum={panchang.nakshatra_num}
                yoga={panchang.yoga}
                yogaNum={panchang.yoga_num}
                currentHora={panchang.current_hora}
                horaStart={panchang.hora_start}
                horaEnd={panchang.hora_end}
              />

              <EnergyBarometers
                focus={panchang.energy_barometers.focus}
                creativity={panchang.energy_barometers.creativity}
                serenity={panchang.energy_barometers.serenity}
                vitality={panchang.energy_barometers.vitality}
              />
            </>
          ) : (
            <Card data-testid="panchang-unavailable">
              <h3 className="text-sm font-semibold text-foreground/70">
                Today&rsquo;s Panchang
              </h3>
              <p className="mt-2 text-sm text-danger">
                {panchangError ?? "Panchang is unavailable right now."}
              </p>
            </Card>
          )}

          <BrewRitualCard />

          <Card>
            <h3 className="text-sm font-semibold text-foreground/70">
              Elemental energy
            </h3>
            <div className="mt-3 flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-medium">Sun — {brew.sun_sign}</span>
                  <span className="text-foreground/60">{brew.roast_archetype}</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                  <div className="h-full w-3/4 rounded-full bg-accent" />
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-medium">Moon — {brew.moon_sign}</span>
                  <span className="text-foreground/60">{brew.energy_weather}</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                  <div className="h-full w-2/3 rounded-full bg-primary" />
                </div>
              </div>
            </div>
          </Card>

          <Card
            className="border-accent/50 bg-surface-muted"
            data-testid="auspicious-hour-callout"
          >
            <p className="text-xs uppercase tracking-wide text-foreground/60">
              {brew.auspicious_window_is_current
                ? "Auspicious hour — happening now"
                : "Next auspicious hour"}
            </p>
            <p className="mt-1 text-lg font-semibold">
              {brew.auspicious_planet} Hora — {formatTime(brew.auspicious_window_start)} to{" "}
              {formatTime(brew.auspicious_window_end)}
            </p>
            <p className="mt-2 text-xs text-foreground/60">
              Current hour: {brew.current_hora_planet} Hora ({brew.hora_is_day ? "day" : "night"}
              {brew.hora_fallback ? ", estimated" : ""})
            </p>
          </Card>
        </div>
      )}
    </div>
  );
}
