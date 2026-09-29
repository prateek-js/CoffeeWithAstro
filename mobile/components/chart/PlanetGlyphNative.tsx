import { G, Image as SvgImage, Text as SvgText, TSpan } from "react-native-svg";

import { PLANET_ICON_SOURCE } from "@/lib/planet-icons";
import type { ThemeColors } from "@/lib/theme";
import { planetAbbreviation, type ChartPlanet } from "@/types/chart";

/**
 * Renders one planet inside a North/South Indian chart cell, ported from
 * `frontend/components/chart/PlanetGlyph.tsx`. Real planet icon (TASK-033)
 * when one exists, with retrograde/chara-karaka markers as a small corner
 * badge; otherwise falls back to the text abbreviation, exactly as before.
 *
 * Unlike the web version, `react-native-svg`'s `Image` element has no
 * `onError` prop, so there is no runtime broken-image fallback here — the
 * only fallback path is a missing `PLANET_ICON_SOURCE` entry (e.g. the
 * Ascendant, or Uranus/Neptune/Pluto).
 */
export interface PlanetGlyphNativeProps {
  planet: ChartPlanet;
  /** Center of the icon/text, in the parent SVG's coordinate space. */
  x: number;
  y: number;
  /** Icon side length; ignored in text-fallback mode. */
  size: number;
  colors: ThemeColors;
}

function karakaColor(karaka: ChartPlanet["chara_karaka"], colors: ThemeColors): string | undefined {
  if (karaka === "Atmakaraka") return colors.warning;
  if (karaka === "Amatyakaraka") return colors.accent;
  return undefined;
}

function karakaSuffix(karaka: ChartPlanet["chara_karaka"]): string {
  if (karaka === "Atmakaraka") return " AK";
  if (karaka === "Amatyakaraka") return " AmK";
  return "";
}

export function PlanetGlyphNative({ planet, x, y, size, colors }: PlanetGlyphNativeProps) {
  const iconSource = PLANET_ICON_SOURCE[planet.name];

  if (!iconSource) {
    return (
      <SvgText
        x={x}
        y={y + 3}
        textAnchor="middle"
        fontSize={9}
        fontWeight="600"
        fill="currentColor"
        testID={`planet-${planet.name}`}
      >
        {planetAbbreviation(planet.name)}
        {planet.retrograde ? "(R)" : ""}
        {planet.chara_karaka && (
          <TSpan fontWeight="bold" fill={karakaColor(planet.chara_karaka, colors)}>
            {karakaSuffix(planet.chara_karaka)}
          </TSpan>
        )}
      </SvgText>
    );
  }

  const badge = `${planet.retrograde ? "(R)" : ""}${karakaSuffix(planet.chara_karaka).trim()}`;

  return (
    <G testID={`planet-${planet.name}`}>
      <SvgImage
        href={iconSource}
        x={x - size / 2}
        y={y - size / 2}
        width={size}
        height={size}
        preserveAspectRatio="xMidYMid slice"
        accessibilityLabel={`${planet.name} icon`}
      />
      {badge && (
        <SvgText
          x={x + size / 2 + 1}
          y={y + 2}
          textAnchor="start"
          fontSize={6}
          fontWeight={planet.chara_karaka ? "bold" : "600"}
          fill={planet.chara_karaka ? karakaColor(planet.chara_karaka, colors) : "currentColor"}
          opacity={planet.chara_karaka ? 1 : 0.8}
        >
          {badge}
        </SvgText>
      )}
    </G>
  );
}
