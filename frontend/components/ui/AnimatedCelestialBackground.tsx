"use client";

/**
 * Deterministic star field (fixed seed, not `Math.random()`) so server and
 * client render identical markup and React doesn't flag a hydration
 * mismatch on first paint.
 */
const STARS = Array.from({ length: 48 }, (_, i) => {
  const x = (i * 47) % 100;
  const y = (i * 71 + 13) % 100;
  const size = 1 + ((i * 13) % 3);
  const delay = (i * 0.37) % 6;
  const duration = 4 + ((i * 7) % 5);
  return { id: i, x, y, size, delay, duration };
});

export function AnimatedCelestialBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <div className="celestial-nebula celestial-nebula-a" />
      <div className="celestial-nebula celestial-nebula-b" />
      
      {/* Star Field Background */}
      <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
        {STARS.map((star) => (
          <circle
            key={star.id}
            className="celestial-star"
            cx={`${star.x}%`}
            cy={`${star.y}%`}
            r={star.size}
            style={{
              animationDelay: `${star.delay}s`,
              animationDuration: `${star.duration}s`,
            }}
          />
        ))}
      </svg>

      {/* Moving Solar System Orbits and Planets */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[120vmax] h-[120vmax] opacity-25 pointer-events-none">
        <svg viewBox="0 0 1000 1000" className="w-full h-full">
          <defs>
            <radialGradient id="sun-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity={1} />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
            </radialGradient>
          </defs>

          {/* Central Star (Sun) */}
          <circle
            cx="500"
            cy="500"
            r="35"
            fill="url(#sun-glow)"
            style={{ opacity: 0.4 }}
          />
          <circle
            cx="500"
            cy="500"
            r="8"
            className="fill-amber-300"
            style={{ opacity: 0.6 }}
          />

          {/* Orbit 1 */}
          <circle
            cx="500"
            cy="500"
            r="160"
            fill="none"
            stroke="var(--border)"
            strokeWidth="1.5"
            strokeDasharray="4 6"
            style={{ opacity: 0.15 }}
          />
          <g
            style={{
              transformOrigin: "500px 500px",
              animation: "celestial-rotate 65s linear infinite",
            }}
          >
            <circle
              cx="500"
              cy="340"
              r="6"
              className="fill-primary"
              style={{
                opacity: 0.5,
                filter: "drop-shadow(0 0 4px var(--primary))",
              }}
            />
          </g>

          {/* Orbit 2 */}
          <circle
            cx="500"
            cy="500"
            r="280"
            fill="none"
            stroke="var(--border)"
            strokeWidth="1.5"
            strokeDasharray="3 5"
            style={{ opacity: 0.12 }}
          />
          <g
            style={{
              transformOrigin: "500px 500px",
              animation: "celestial-rotate 110s linear infinite",
            }}
          >
            <circle
              cx="500"
              cy="220"
              r="9"
              className="fill-accent"
              style={{
                opacity: 0.4,
                filter: "drop-shadow(0 0 6px var(--accent))",
              }}
            />
          </g>

          {/* Orbit 3 */}
          <circle
            cx="500"
            cy="500"
            r="400"
            fill="none"
            stroke="var(--border)"
            strokeWidth="1.5"
            strokeDasharray="5 7"
            style={{ opacity: 0.08 }}
          />
          <g
            style={{
              transformOrigin: "500px 500px",
              animation: "celestial-rotate 170s linear infinite",
            }}
          >
            <circle
              cx="500"
              cy="100"
              r="12"
              className="fill-foreground"
              style={{
                opacity: 0.3,
                filter: "drop-shadow(0 0 8px var(--foreground))",
              }}
            />
            {/* Moon revolving around Orbit 3 planet */}
            <g
              style={{
                transformOrigin: "500px 100px",
                animation: "celestial-rotate 20s linear infinite",
              }}
            >
              <circle
                cx="500"
                cy="84"
                r="3.5"
                className="fill-primary"
                style={{ opacity: 0.4 }}
              />
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
}
