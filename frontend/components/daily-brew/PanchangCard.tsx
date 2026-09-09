import { Card } from "@/components/ui/Card";

export interface PanchangCardProps {
  tithi: string;
  tithiNum: number;
  nakshatra: string;
  nakshatraNum: number;
  yoga: string;
  yogaNum: number;
  currentHora: string;
  horaStart: string;
  horaEnd: string;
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

export function PanchangCard({
  tithi,
  tithiNum,
  nakshatra,
  nakshatraNum,
  yoga,
  yogaNum,
  currentHora,
  horaStart,
  horaEnd,
}: PanchangCardProps) {
  return (
    <Card className="border-accent/40 bg-surface">
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-foreground/60">
            Cosmic Calendar
          </p>
          <h2 className="mt-1 text-xl font-serif font-semibold">
            Today&rsquo;s Panchang
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
          <div className="rounded-lg border border-border bg-surface-muted p-3">
            <p className="text-xs text-foreground/60">Tithi (Lunar Day)</p>
            <p className="mt-1 font-serif text-base font-semibold text-primary">
              {tithi}
            </p>
            <p className="text-xs text-foreground/40">Day #{tithiNum} of phase</p>
          </div>

          <div className="rounded-lg border border-border bg-surface-muted p-3">
            <p className="text-xs text-foreground/60">Nakshatra (Star)</p>
            <p className="mt-1 font-serif text-base font-semibold text-accent">
              {nakshatra}
            </p>
            <p className="text-xs text-foreground/40">Mansion #{nakshatraNum}/27</p>
          </div>

          <div className="rounded-lg border border-border bg-surface-muted p-3">
            <p className="text-xs text-foreground/60">Yoga (Soli-Lunar Union)</p>
            <p className="mt-1 font-serif text-base font-semibold text-foreground">
              {yoga}
            </p>
            <p className="text-xs text-foreground/40">Union #{yogaNum}/27</p>
          </div>

          <div className="rounded-lg border border-border bg-surface-muted p-3">
            <p className="text-xs text-foreground/60">Current Hora (Hour)</p>
            <p className="mt-1 font-serif text-base font-semibold text-primary">
              {currentHora} Hora
            </p>
            <p className="text-xs text-foreground/40">
              {formatTime(horaStart)} - {formatTime(horaEnd)}
            </p>
          </div>
        </div>
      </div>
    </Card>
  );
}
