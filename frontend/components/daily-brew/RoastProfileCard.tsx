import { Card } from "@/components/ui/Card";

/**
 * Hero card for the Daily Brew page (plan.md Task 29): the roast archetype,
 * flavor notes, and the Sun/Moon signs the profile was derived from. All
 * colors come from Task 25's theme tokens so the card re-themes with the
 * 4-theme switcher without any change here.
 */

export interface RoastProfileCardProps {
  sunSign: string;
  roastArchetype: string;
  flavorNotes: string[];
  moonSign: string;
  energyWeather: string;
  planetaryGovernor: string;
  mahadashaLord: string;
  antardashaLord: string;
}

export function RoastProfileCard({
  sunSign,
  roastArchetype,
  flavorNotes,
  moonSign,
  energyWeather,
  planetaryGovernor,
  mahadashaLord,
  antardashaLord,
}: RoastProfileCardProps) {
  return (
    <Card className="border-primary/40">
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-foreground/60">
            Today&rsquo;s roast for your {sunSign} Sun
          </p>
          <h2 className="mt-1 text-2xl font-semibold" data-testid="roast-archetype">
            {roastArchetype}
          </h2>
        </div>

        {flavorNotes.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {flavorNotes.map((note) => (
              <span
                key={note}
                className="rounded-full border border-border bg-surface-muted px-3 py-1 text-xs"
                data-testid="flavor-note"
              >
                {note}
              </span>
            ))}
          </div>
        )}

        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <p className="text-foreground/60">Moon weather</p>
            <p className="mt-1" data-testid="energy-weather">
              <span className="font-medium">{moonSign} Moon</span> — {energyWeather}
            </p>
          </div>
          <div>
            <p className="text-foreground/60">Planetary governor</p>
            <p className="mt-1" data-testid="planetary-governor">
              {planetaryGovernor}{" "}
              <span className="text-foreground/60">
                ({mahadashaLord} Mahadasha / {antardashaLord} Antardasha)
              </span>
            </p>
          </div>
        </div>
      </div>
    </Card>
  );
}
