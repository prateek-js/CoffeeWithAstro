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
    </div>
  );
}
