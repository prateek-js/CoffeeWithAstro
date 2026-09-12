"use client";

import { CoffeeCupArt } from "@/components/ui/CoffeeCupArt";

export interface CosmicBrewLoaderProps {
  title?: string;
  subtitle?: string;
  className?: string;
}

const PLANETARY_GLYPHS = [
  { symbol: "☉", name: "Sun" },
  { symbol: "☽", name: "Moon" },
  { symbol: "♂", name: "Mars" },
  { symbol: "☿", name: "Mercury" },
  { symbol: "♃", name: "Jupiter" },
  { symbol: "♀", name: "Venus" },
  { symbol: "♄", name: "Saturn" },
  { symbol: "☊", name: "Rahu" },
];

export function CosmicBrewLoader({
  title = "Brewing Celestial Chart...",
  subtitle = "Reading planetary alignments and cosmic coffee grounds",
  className = "",
}: CosmicBrewLoaderProps) {
  return (
    <div
      className={`relative flex flex-col items-center justify-center p-8 text-center select-none ${className}`}
      data-testid="cosmic-brew-loader"
      role="status"
      aria-live="polite"
    >
      {/* Visual brewing cup with celestial rings */}
      <div className="relative mb-6 flex items-center justify-center">
        {/* Soft background cosmic glow */}
        <div className="pointer-events-none absolute -inset-8 rounded-full bg-gradient-to-r from-primary/20 via-accent/20 to-primary/10 blur-2xl animate-pulse" />

        {/* Orbiting Planetary Glyphs Ring */}
        <div className="pointer-events-none absolute -inset-8 flex items-center justify-center animate-spin-slow">
          {PLANETARY_GLYPHS.map((planet, index) => {
            const angle = (index / PLANETARY_GLYPHS.length) * 2 * Math.PI;
            const radius = 68; // px from center
            const x = Math.round(Math.cos(angle) * radius);
            const y = Math.round(Math.sin(angle) * radius);

            return (
              <span
                key={planet.name}
                className="absolute text-xs font-serif text-primary/60"
                style={{
                  transform: `translate(${x}px, ${y}px)`,
                }}
                title={planet.name}
              >
                {planet.symbol}
              </span>
            );
          })}
        </div>

        {/* The Animated Coffee Cup with Galaxy Crema & Steam */}
        <CoffeeCupArt size="sm" />
      </div>

      {/* Atmospheric Text & Status */}
      <div className="relative z-10 flex flex-col items-center gap-2 max-w-sm">
        <div className="flex items-center gap-2">
          <span className="text-xs text-accent animate-pulse">✦</span>
          <h3 className="font-serif text-lg font-medium text-foreground tracking-tight">
            {title}
          </h3>
          <span className="text-xs text-accent animate-pulse">✦</span>
        </div>

        <p className="text-xs text-foreground/65 leading-relaxed">
          {subtitle}
        </p>

        {/* Subtle breathing dots */}
        <div className="mt-2 flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-primary/70 animate-bounce" style={{ animationDelay: "0ms" }} />
          <span className="h-1.5 w-1.5 rounded-full bg-accent/70 animate-bounce" style={{ animationDelay: "150ms" }} />
          <span className="h-1.5 w-1.5 rounded-full bg-primary/70 animate-bounce" style={{ animationDelay: "300ms" }} />
        </div>
      </div>
    </div>
  );
}
