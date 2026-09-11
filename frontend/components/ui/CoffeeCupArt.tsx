"use client";

interface CoffeeCupArtProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function CoffeeCupArt({ size = "md", className = "" }: CoffeeCupArtProps) {
  const dimensionClass = {
    sm: "w-28 h-28",
    md: "w-44 h-44",
    lg: "w-64 h-64 sm:w-72 sm:h-72",
  }[size];

  return (
    <div className={`relative flex items-center justify-center select-none ${dimensionClass} ${className}`}>
      {/* Planetary Aura Glow */}
      <div className="absolute inset-0 rounded-full bg-primary/20 blur-3xl" />
      <div className="absolute inset-4 rounded-full bg-accent/15 blur-xl animate-pulse" />

      {/* Orbiting Planetary Ring (Saturn / Celestial Ring) */}
      <div
        className="pointer-events-none absolute -inset-3 rounded-[50%] border border-accent/40 opacity-70"
        style={{
          transform: "rotate(-25deg) scaleY(0.45)",
          boxShadow: "0 0 15px var(--accent)",
        }}
      />
      <div
        className="pointer-events-none absolute -inset-6 rounded-[50%] border border-dashed border-primary/30 opacity-50 animate-spin-slow"
        style={{
          transform: "rotate(15deg) scaleY(0.4)",
        }}
      />

      {/* Steam Wisps */}
      <div className="pointer-events-none absolute -top-8 flex gap-3">
        <span className="h-10 w-2.5 rounded-full bg-gradient-to-t from-primary/50 to-transparent blur-[2px] animate-steam" />
        <span className="h-14 w-3 rounded-full bg-gradient-to-t from-accent/60 to-transparent blur-[3px] animate-steam-delayed" />
        <span className="h-9 w-2 rounded-full bg-gradient-to-t from-primary/40 to-transparent blur-[2px] animate-steam" style={{ animationDelay: "1s" }} />
      </div>

      {/* Main Coffee Mug & Galaxy Latte Art SVG */}
      <svg
        viewBox="0 0 200 200"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10 h-full w-full drop-shadow-[0_12px_24px_rgba(0,0,0,0.35)]"
      >
        <defs>
          <radialGradient id="cremaGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.9" />
            <stop offset="45%" stopColor="var(--primary)" stopOpacity="0.8" />
            <stop offset="85%" stopColor="#2c180e" />
            <stop offset="100%" stopColor="#150a04" />
          </radialGradient>

          <linearGradient id="cupCeramic" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--surface)" />
            <stop offset="100%" stopColor="var(--surface-muted)" />
          </linearGradient>

          <linearGradient id="goldBorder" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--accent)" />
            <stop offset="50%" stopColor="var(--primary)" />
            <stop offset="100%" stopColor="var(--border)" />
          </linearGradient>
        </defs>

        {/* Saucer / Orbital Plate */}
        <ellipse cx="100" cy="160" rx="78" ry="24" fill="url(#cupCeramic)" stroke="url(#goldBorder)" strokeWidth="1.5" />
        <ellipse cx="100" cy="158" rx="60" ry="17" fill="var(--surface-muted)" opacity="0.4" />

        {/* Cup Handle */}
        <path
          d="M142 90 C175 90, 175 135, 138 138"
          stroke="url(#cupCeramic)"
          strokeWidth="11"
          strokeLinecap="round"
        />
        <path
          d="M142 90 C175 90, 175 135, 138 138"
          stroke="url(#goldBorder)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />

        {/* Cup Body */}
        <path
          d="M50 75 C50 145, 70 152, 100 152 C130 152, 150 145, 150 75 Z"
          fill="url(#cupCeramic)"
          stroke="url(#goldBorder)"
          strokeWidth="2"
        />

        {/* Cup Interior / Rim Ellipse */}
        <ellipse cx="100" cy="75" rx="50" ry="20" fill="url(#cremaGrad)" stroke="url(#goldBorder)" strokeWidth="2" />

        {/* Galaxy Latte Art (Spiral Galaxy Swirl) */}
        <g className="animate-spin-slow origin-[100px_75px]">
          {/* Galactic spiral arm 1 */}
          <path
            d="M100 75 Q115 70, 122 75 T134 82"
            stroke="var(--foreground)"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.75"
          />
          {/* Galactic spiral arm 2 */}
          <path
            d="M100 75 Q85 80, 78 75 T66 68"
            stroke="var(--foreground)"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.75"
          />
          {/* Galactic spiral arm 3 */}
          <path
            d="M100 75 Q105 85, 102 90 T90 92"
            stroke="var(--accent)"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.85"
          />
          {/* Core Star / Sun Glyph in center */}
          <circle cx="100" cy="75" r="3" fill="var(--foreground)" opacity="0.9" />
          <circle cx="100" cy="75" r="5" stroke="var(--accent)" strokeWidth="0.8" fill="none" opacity="0.8" />
          {/* Stardust specks */}
          <circle cx="118" cy="72" r="1" fill="#fff" opacity="0.9" />
          <circle cx="82" cy="77" r="1.2" fill="#fff" opacity="0.8" />
          <circle cx="95" cy="65" r="1" fill="var(--accent)" opacity="0.9" />
          <circle cx="108" cy="85" r="1" fill="var(--accent)" opacity="0.9" />
        </g>

        {/* Constellation Star Sparkles around the cup */}
        <g opacity="0.75">
          {/* Sparkle 1 */}
          <path d="M42 50 L44 56 L50 58 L44 60 L42 66 L40 60 L34 58 L40 56 Z" fill="var(--accent)" />
          {/* Sparkle 2 */}
          <path d="M165 60 L166.5 64 L170.5 65.5 L166.5 67 L165 71 L163.5 67 L159.5 65.5 L163.5 64 Z" fill="var(--primary)" />
          {/* Sparkle 3 */}
          <circle cx="48" cy="120" r="1.5" fill="var(--accent)" />
          <circle cx="158" cy="148" r="1.5" fill="var(--primary)" />
        </g>
      </svg>
    </div>
  );
}
