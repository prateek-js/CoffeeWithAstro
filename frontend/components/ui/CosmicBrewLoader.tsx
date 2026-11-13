"use client";

export interface CosmicBrewLoaderProps {
  title?: string;
  subtitle?: string;
  className?: string;
  /** Layout density: "full" hero orrery, "compact" card loader, or "bar" horizontal loading bar. */
  variant?: "full" | "compact" | "bar";
  /** Optional 0–100 percentage; omit for continuous brewing sweep animation. */
  progress?: number;
}

function BrewingCupCore({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const box = size === "sm" ? "h-8 w-8" : size === "md" ? "h-14 w-14" : "h-16 w-16";
  return (
    <div className={`relative z-20 flex items-center justify-center ${box}`}>
      {/* Solar photosphere warmth behind the cup */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-3 rounded-full bg-gradient-to-tr from-primary/35 via-accent/30 to-transparent blur-lg animate-pulse"
      />

      {/* Rising aromatic steam wisps weaving past inner orbits */}
      {size !== "sm" && (
        <div aria-hidden="true" className="pointer-events-none absolute -top-5 flex gap-1.5">
          <span className="h-5 w-1.5 rounded-full bg-gradient-to-t from-accent/60 to-transparent blur-[1px] animate-steam" />
          <span className="h-7 w-1.5 rounded-full bg-gradient-to-t from-primary/70 to-transparent blur-[1px] animate-steam-delayed" />
          <span
            className="h-4 w-1 rounded-full bg-gradient-to-t from-accent/50 to-transparent blur-[1px] animate-steam"
            style={{ animationDelay: "0.9s" }}
          />
        </div>
      )}

      <svg
        viewBox="0 0 80 80"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="relative z-10 h-full w-full drop-shadow-[0_4px_14px_rgba(217,119,6,0.35)]"
      >
        <defs>
          <radialGradient id="loaderCrema" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="var(--accent)" />
            <stop offset="55%" stopColor="var(--primary)" />
            <stop offset="100%" stopColor="#2c160b" />
          </radialGradient>
          <linearGradient id="loaderCeramic" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--surface)" />
            <stop offset="100%" stopColor="var(--surface-muted)" />
          </linearGradient>
        </defs>

        {/* Saucer like a golden planetary ring */}
        <ellipse
          cx="40"
          cy="63"
          rx="27"
          ry="7.5"
          fill="url(#loaderCeramic)"
          stroke="var(--accent)"
          strokeWidth="1.2"
          strokeOpacity="0.7"
        />

        {/* Handle */}
        <path
          d="M57 35 C68 35, 68 52, 55 53"
          stroke="var(--accent)"
          strokeWidth="3.2"
          strokeLinecap="round"
        />

        {/* Cup body */}
        <path
          d="M20 30 C20 56, 28 60, 40 60 C52 60, 60 56, 60 30 Z"
          fill="url(#loaderCeramic)"
          stroke="var(--accent)"
          strokeWidth="1.5"
        />

        {/* Brewing espresso & crema surface */}
        <ellipse
          cx="40"
          cy="30"
          rx="20"
          ry="7.5"
          fill="url(#loaderCrema)"
          stroke="var(--accent)"
          strokeWidth="1.2"
        />

        {/* Simmering crema ripple */}
        <ellipse
          cx="40"
          cy="30"
          rx="12"
          ry="4"
          stroke="var(--foreground)"
          strokeOpacity="0.6"
          strokeWidth="1"
          strokeDasharray="6 4"
          className="brew-liquid-simmer origin-center"
        />

        {/* Glowing star heart inside crema */}
        <circle cx="40" cy="30" r="2.2" fill="#fffaf3" />
      </svg>
    </div>
  );
}

function SolarSystemOrrery({ compact }: { compact: boolean }) {
  const frameSize = compact ? "h-44 w-44" : "h-60 w-60";

  return (
    <div
      className={`relative flex items-center justify-center ${frameSize}`}
      data-testid="cosmic-solar-system"
      aria-hidden="true"
    >
      {/* Ambient nebula radiance */}
      <div className="pointer-events-none absolute inset-3 rounded-full bg-gradient-to-tr from-primary/15 via-accent/10 to-transparent blur-2xl" />

      {/* Outer lunar-node orbit (Rahu / Ketu) */}
      <div className="solar-orbit-nodes pointer-events-none absolute inset-1 rounded-full border border-dashed border-border/70">
        <span
          className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-foreground/60 ring-2 ring-background"
          title="Rahu"
        />
        <span
          className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-foreground/40 ring-2 ring-background"
          title="Ketu"
        />
      </div>

      {/* Ringed Saturn orbit */}
      <div className="solar-orbit-4 pointer-events-none absolute inset-3.5 rounded-full border border-border/60">
        {/* Saturn with diagonal planetary ring */}
        <span className="absolute right-[12%] top-[8%] flex items-center justify-center">
          <span className="h-3.5 w-3.5 rounded-full bg-gradient-to-br from-indigo-300 to-indigo-600 shadow-[0_0_10px_rgba(129,140,248,0.65)]" />
          <span
            className="absolute h-2 w-6 rounded-[50%] border border-indigo-200/80"
            style={{ transform: "rotate(-28deg)" }}
          />
        </span>
      </div>

      {/* Jupiter & Mars orbit */}
      <div className="solar-orbit-3 pointer-events-none absolute inset-8 rounded-full border border-primary/30">
        {/* Jupiter */}
        <span className="absolute -left-2 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-gradient-to-br from-amber-200 via-amber-500 to-amber-800 shadow-[0_0_12px_rgba(245,158,11,0.7)]" />
        {/* Mars */}
        <span className="absolute bottom-[14%] right-[12%] h-2.5 w-2.5 rounded-full bg-gradient-to-br from-orange-300 to-red-600 shadow-[0_0_8px_rgba(239,68,68,0.6)]" />
      </div>

      {/* Earth/Moon & Venus orbit */}
      <div className="solar-orbit-2 pointer-events-none absolute inset-[3.1rem] rounded-full border border-accent/35">
        {/* Earth */}
        <span className="absolute -top-1.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-gradient-to-br from-sky-300 to-blue-600 shadow-[0_0_8px_rgba(56,189,248,0.6)]" />
        {/* Venus */}
        <span className="absolute bottom-[10%] left-[15%] h-2.5 w-2.5 rounded-full bg-gradient-to-br from-rose-200 to-amber-400 shadow-[0_0_8px_rgba(244,114,182,0.5)]" />
      </div>

      {/* Inner Mercury orbit */}
      <div className="solar-orbit-1 pointer-events-none absolute inset-[4.3rem] rounded-full border border-accent/45">
        <span className="absolute -right-1 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-emerald-300 shadow-[0_0_6px_rgba(52,211,153,0.7)]" />
      </div>

      {/* Central Brewing Coffee Cup */}
      <BrewingCupCore size={compact ? "md" : "lg"} />
    </div>
  );
}

function BrewProgressBar({
  label,
  progress,
}: {
  label: string;
  progress?: number;
}) {
  const clamped =
    typeof progress === "number" ? Math.max(0, Math.min(100, progress)) : undefined;

  return (
    <div className="w-full">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        className="relative h-2 w-full overflow-hidden rounded-full border border-border/80 bg-surface-muted"
      >
        {typeof clamped === "number" ? (
          <div
            className="h-full rounded-full bg-gradient-to-r from-primary via-accent to-amber-200 transition-all duration-500"
            style={{ width: `${clamped}%` }}
          />
        ) : (
          <div className="brew-progress-indeterminate relative h-full w-1/2 rounded-full bg-gradient-to-r from-primary/20 via-primary to-accent">
            <span className="absolute right-0 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-amber-100 shadow-[0_0_8px_var(--accent)]" />
          </div>
        )}
      </div>
    </div>
  );
}

export function CosmicBrewLoader({
  title = "Brewing Celestial Chart...",
  subtitle = "Reading planetary alignments and cosmic coffee grounds",
  className = "",
  variant = "full",
  progress,
}: CosmicBrewLoaderProps) {
  if (variant === "bar") {
    return (
      <div
        className={`flex items-center gap-4 select-none ${className}`}
        data-testid="cosmic-brew-loader"
        role="status"
        aria-live="polite"
      >
        {/* Mini solar cup emblem */}
        <div
          className="relative flex h-14 w-14 shrink-0 items-center justify-center"
          data-testid="cosmic-solar-system"
          aria-hidden="true"
        >
          <div className="solar-orbit-2 pointer-events-none absolute inset-0 rounded-full border border-accent/40">
            <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-accent shadow-[0_0_6px_var(--accent)]" />
          </div>
          <div className="solar-orbit-1 pointer-events-none absolute inset-2 rounded-full border border-dashed border-primary/40">
            <span className="absolute -bottom-0.5 right-1 h-1.5 w-1.5 rounded-full bg-primary" />
          </div>
          <BrewingCupCore size="sm" />
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="truncate font-serif text-sm font-semibold text-foreground">
              {title}
            </h3>
            {typeof progress === "number" && (
              <span className="font-mono text-xs tabular-nums text-accent">
                {Math.round(progress)}%
              </span>
            )}
          </div>
          <BrewProgressBar label={title} progress={progress} />
          <p className="truncate text-xs text-foreground/65">{subtitle}</p>
        </div>
      </div>
    );
  }

  const compact = variant === "compact";

  return (
    <div
      className={`relative flex flex-col items-center justify-center text-center select-none ${
        compact ? "px-6 py-7" : "px-6 py-10"
      } ${className}`}
      data-testid="cosmic-brew-loader"
      role="status"
      aria-live="polite"
    >
      <div className={compact ? "mb-4" : "mb-5"}>
        <SolarSystemOrrery compact={compact} />
      </div>

      <div className="relative z-10 flex w-full max-w-sm flex-col items-center gap-2.5">
        <div className="flex items-center gap-2">
          <span className="text-xs text-accent" aria-hidden="true">
            ✦
          </span>
          <h3 className="font-serif text-lg font-semibold tracking-tight text-foreground">
            {title}
          </h3>
          <span className="text-xs text-accent" aria-hidden="true">
            ✦
          </span>
        </div>

        <p className="text-xs leading-relaxed text-foreground/70">{subtitle}</p>

        <div className="mt-1.5 w-full max-w-xs">
          <BrewProgressBar label={title} progress={progress} />
        </div>

        <p className="font-mono text-[11px] tracking-wide text-foreground/50">
          Ephemeris · Planetary Orbits · Daily Roast
        </p>
      </div>
    </div>
  );
}
