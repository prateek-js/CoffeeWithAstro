/**
 * Pure mathematical 2D SVG Astrolabe Exporter (TASK-017).
 *
 * Generates an elegant, high-fidelity vector projection of the 3D celestial
 * sphere (overhead ecliptic plane view) without any runtime 3D libraries or
 * PDF dependencies. Designed for crisp, black & white print and PDF dossiers.
 */
import type { RawChartData, RawChartPlanet } from "@/types/chart";
import { ZODIAC_SIGNS, PLANET_STYLING } from "@/lib/celestial-coordinates";

export interface AstrolabeSvgOptions {
  size?: number;
  monochrome?: boolean;
}

/**
 * Calculates (x, y) coordinates on an SVG canvas from polar angle (degrees) and radius.
 * Angle 0° corresponds to 3 o'clock (East / Aries start) in mathematical polar space.
 */
export function polarToCartesianSvg(
  cx: number,
  cy: number,
  radius: number,
  degrees: number,
): { x: number; y: number } {
  const rad = (degrees * Math.PI) / 180;
  return {
    x: Math.round((cx + radius * Math.cos(rad)) * 100) / 100,
    y: Math.round((cy + radius * Math.sin(rad)) * 100) / 100,
  };
}

/**
 * Generates a self-contained, print-ready SVG string representing the
 * Celestial Astrolabe.
 */
export function generateAstrolabeSvg(
  chart: RawChartData,
  options: AstrolabeSvgOptions = {},
): string {
  const size = options.size ?? 600;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.44; // Outer boundary (e.g. 264 at size 600)
  const zodiacR = size * 0.36; // Zodiac ring inner radius
  const innerR = size * 0.28; // Planetary ring inner radius
  const centerR = 14;

  const strokeColor = "#1e293b";
  const lightStroke = "#cbd5e1";
  const textColor = "#0f172a";

  const svgParts: string[] = [];

  // Opening SVG tag
  svgParts.push(
    `<svg viewBox="0 0 ${size} ${size}" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" class="astrolabe-print-svg" style="font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;">`,
  );

  // Background circle
  svgParts.push(
    `<circle cx="${cx}" cy="${cy}" r="${outerR}" fill="#fafafa" stroke="${strokeColor}" stroke-width="2" />`,
  );
  svgParts.push(
    `<circle cx="${cx}" cy="${cy}" r="${zodiacR}" fill="none" stroke="${lightStroke}" stroke-width="1.5" />`,
  );
  svgParts.push(
    `<circle cx="${cx}" cy="${cy}" r="${innerR}" fill="none" stroke="${lightStroke}" stroke-width="1" stroke-dasharray="3,3" />`,
  );

  // 12 Zodiac Segments (30° each)
  ZODIAC_SIGNS.forEach((sign) => {
    const divider = polarToCartesianSvg(cx, cy, outerR, sign.startDeg);
    const innerDivider = polarToCartesianSvg(cx, cy, zodiacR, sign.startDeg);
    svgParts.push(
      `<line x1="${innerDivider.x}" y1="${innerDivider.y}" x2="${divider.x}" y2="${divider.y}" stroke="${lightStroke}" stroke-width="1.5" />`,
    );

    // Label at the middle of the sign
    const midDeg = sign.startDeg + 15;
    const labelPos = polarToCartesianSvg(cx, cy, (outerR + zodiacR) / 2, midDeg);
    svgParts.push(
      `<text x="${labelPos.x}" y="${labelPos.y + 4}" font-size="11" font-weight="600" text-anchor="middle" fill="${textColor}">${sign.symbol} ${sign.sanskrit.slice(0, 3)}</text>`,
    );
  });

  // 12 House Cusps (Bhava Cusps) from chart.house_cusps.cusps
  if (chart.house_cusps?.cusps) {
    chart.house_cusps.cusps.slice(0, 12).forEach((cuspDeg, i) => {
      const houseNum = i + 1;
      const cuspPoint = polarToCartesianSvg(cx, cy, outerR, cuspDeg);
      const startPoint = polarToCartesianSvg(cx, cy, centerR, cuspDeg);
      const labelPoint = polarToCartesianSvg(cx, cy, outerR + 14, cuspDeg);

      // Cusp Ray line
      svgParts.push(
        `<line x1="${startPoint.x}" y1="${startPoint.y}" x2="${cuspPoint.x}" y2="${cuspPoint.y}" stroke="${strokeColor}" stroke-width="1" stroke-dasharray="4,3" opacity="0.65" />`,
      );

      // House number marker
      svgParts.push(
        `<text x="${labelPoint.x}" y="${labelPoint.y + 3}" font-size="9" font-weight="700" text-anchor="middle" fill="${strokeColor}">H${houseNum}</text>`,
      );
    });
  }

  // Active Planets
  const planets = chart.planets ?? [];
  planets.forEach((planet: RawChartPlanet, idx) => {
    // Stagger orbit radius slightly to prevent overlapping glyphs
    const staggerOffset = ((idx % 3) - 1) * 16;
    const planetRadius = (zodiacR + innerR) / 2 + staggerOffset;

    const pos = polarToCartesianSvg(cx, cy, planetRadius, planet.longitude);
    const styling = PLANET_STYLING[planet.name];
    const symbol = styling?.symbol ?? "✦";

    // Planet marker circle
    svgParts.push(
      `<circle cx="${pos.x}" cy="${pos.y}" r="8" fill="#ffffff" stroke="${strokeColor}" stroke-width="1.5" />`,
    );

    // Planet symbol inside circle
    svgParts.push(
      `<text x="${pos.x}" y="${pos.y + 3.5}" font-size="8.5" font-weight="bold" text-anchor="middle" fill="${strokeColor}">${symbol}</text>`,
    );

    // Planet Name & Degree label slightly offset
    const textRadius = planetRadius + (staggerOffset >= 0 ? 15 : -14);
    const textPos = polarToCartesianSvg(cx, cy, textRadius, planet.longitude);
    svgParts.push(
      `<text x="${textPos.x}" y="${textPos.y + 2.5}" font-size="8" font-weight="600" text-anchor="middle" fill="${textColor}">${planet.name.slice(0, 3)} ${planet.degree_in_sign.toFixed(0)}°</text>`,
    );
  });

  // Center Observer Point (Birth Coordinate)
  svgParts.push(
    `<circle cx="${cx}" cy="${cy}" r="${centerR}" fill="#ffffff" stroke="${strokeColor}" stroke-width="2" />`,
  );
  svgParts.push(
    `<circle cx="${cx}" cy="${cy}" r="4" fill="${strokeColor}" />`,
  );
  svgParts.push(
    `<text x="${cx}" y="${cy + 24}" font-size="8.5" font-weight="600" text-anchor="middle" fill="${textColor}">Lagna / Observer</text>`,
  );

  // Closing SVG tag
  svgParts.push(`</svg>`);

  return svgParts.join("\n");
}
