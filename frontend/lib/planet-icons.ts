/**
 * Real planet icon assets for the birth chart (TASK-033), sourced from the
 * open-source `MoonDasha/vedic-planetary-transits` repo (MIT License — see
 * `public/planets/ATTRIBUTION.md`). Mirrors `mobile/lib/planet-icons.ts`;
 * keep both in sync.
 *
 * Only the 9 traditional grahas get icons. Everything else (the Ascendant
 * pseudo-planet, and Uranus/Neptune/Pluto if ever added) has no entry here
 * and falls back to `planetAbbreviation()` text — the same graceful
 * fallback behavior the reference repo uses for its own missing icons.
 */
export const PLANET_ICON_SRC: Readonly<Record<string, string>> = {
  Sun: "/planets/sun.png",
  Moon: "/planets/moon.png",
  Mars: "/planets/mars.png",
  Mercury: "/planets/mercury.png",
  Jupiter: "/planets/jupiter.png",
  Venus: "/planets/venus.png",
  Saturn: "/planets/saturn.png",
  Rahu: "/planets/rahu.png",
  Ketu: "/planets/ketu.png",
};
