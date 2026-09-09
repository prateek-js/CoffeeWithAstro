import { Card } from "@/components/ui/Card";

export interface EnergyBarometersProps {
  focus: number;
  creativity: number;
  serenity: number;
  vitality: number;
}

export function EnergyBarometers({ focus, creativity, serenity, vitality }: EnergyBarometersProps) {
  const gauges = [
    { label: "Focus & Discipline (Saturn)", value: focus, color: "bg-amber-600", desc: "Your analytical and work concentration potential." },
    { label: "Creativity & Expressiveness (Mercury)", value: creativity, color: "bg-emerald-500", desc: "Mental quickness and conversational fluidity." },
    { label: "Serenity & Harmony (Venus)", value: serenity, color: "bg-pink-500", desc: "Emotional calm, aesthetic appreciation, and relational flow." },
    { label: "Vitality & Drive (Mars/Sun)", value: vitality, color: "bg-red-500", desc: "Physical energy weather and inner solar power." },
  ];

  return (
    <Card className="border-primary/35">
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-foreground/60">
            Astrological Influences
          </p>
          <h2 className="mt-1 text-xl font-serif font-semibold">
            Planetary Energy Barometers
          </h2>
          <p className="text-xs text-foreground/60 mt-1">
            Dynamic energy scores computed from current transit aspects to your natal chart.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {gauges.map((g) => (
            <div key={g.label} className="flex flex-col gap-2 rounded-lg border border-border bg-surface-muted p-3">
              <div className="flex justify-between items-baseline">
                <span className="text-sm font-medium text-foreground">{g.label}</span>
                <span className="text-sm font-bold font-mono text-primary">{g.value}%</span>
              </div>
              
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface">
                {/* Fallback to primary if custom color tailwind v4 class is nested */}
                <div 
                  className={`h-full rounded-full ${g.color} transition-all duration-500`}
                  style={{ width: `${g.value}%` }} 
                />
              </div>

              <p className="text-xs text-foreground/60 font-light mt-1">
                {g.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}
