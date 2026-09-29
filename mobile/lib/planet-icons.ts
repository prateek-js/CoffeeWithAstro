import type { ImageSourcePropType } from "react-native";

/**
 * Real planet icon assets for the birth chart (TASK-033), sourced from the
 * open-source `MoonDasha/vedic-planetary-transits` repo (MIT License — see
 * `frontend/public/planets/ATTRIBUTION.md`). Mirrors
 * `frontend/lib/planet-icons.ts`; keep both in sync.
 *
 * Metro requires static `require()` paths (no dynamic string lookup), so
 * unlike the web version this is a literal map rather than a template —
 * same 9 traditional grahas, same fallback-to-text behavior for anything
 * not listed here (the Ascendant pseudo-planet, Uranus/Neptune/Pluto).
 */
export const PLANET_ICON_SOURCE: Readonly<Record<string, ImageSourcePropType>> = {
  Sun: require("../assets/images/planets/sun.png"),
  Moon: require("../assets/images/planets/moon.png"),
  Mars: require("../assets/images/planets/mars.png"),
  Mercury: require("../assets/images/planets/mercury.png"),
  Jupiter: require("../assets/images/planets/jupiter.png"),
  Venus: require("../assets/images/planets/venus.png"),
  Saturn: require("../assets/images/planets/saturn.png"),
  Rahu: require("../assets/images/planets/rahu.png"),
  Ketu: require("../assets/images/planets/ketu.png"),
};
