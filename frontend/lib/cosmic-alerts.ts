/**
 * Pure logic behind the dashboard's "Cosmic Sky" card (BUG-018): the four
 * radar tiles for the current sky, and the short personalised alert lines
 * for the active kundli derived from the backend transit snapshot.
 */

import {
  calculateMoonIngressSchedule,
  ZODIAC_SIGNS,
  type PlanetaryPosition,
} from "@/lib/moon-transit-engine";
import { computeVedicDignity } from "@/lib/planet-status";
import { isFavorableHouse, type TransitPlanetKey } from "@/lib/transit-lenses";
import type { TransitSnapshot } from "@/lib/transit-snapshot";

export const SIGN_SANSKRIT = [
  "Mesha", "Vrishabha", "Mithuna", "Karka", "Simha", "Kanya",
  "Tula", "Vrischika", "Dhanu", "Makara", "Kumbha", "Meena",
] as const;

export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
}

// ---------------------------------------------------------------------------
// Radar tiles
// ---------------------------------------------------------------------------

export interface RadarCard {
  name: string;
  glyph: string;
  label: string;
  tone: "primary" | "accent";
  title: string;
  detail: string;
}

const RADAR_BODIES = [
  { name: "Sun", glyph: "☉", label: "Solar Pulse", tone: "primary" },
  { name: "Moon", glyph: "☽", label: "Lunar Flow", tone: "accent" },
  { name: "Jupiter", glyph: "♃", label: "Expansion", tone: "primary" },
  { name: "Saturn", glyph: "♄", label: "Discipline", tone: "accent" },
] as const;

const DIGNITY_LABELS = {
  exalted: "Exalted",
  debilitated: "Debilitated",
  moolatrikona: "Moolatrikona",
  own: "Own sign",
  neutral: null,
} as const;

/**
 * `exact` is true only for Swiss Ephemeris values (the backend snapshot). The
 * client engine is off by several degrees for some bodies (Jupiter) and never
 * reports retrograde, so approximate positions show just the sign and its
 * lord: no degree, nakshatra, dignity or retrograde claims.
 */
export function buildRadarCards(
  positions: readonly PlanetaryPosition[],
  { exact }: { exact: boolean },
): RadarCard[] {
  return RADAR_BODIES.flatMap((body) => {
    const p = positions.find((position) => position.name === body.name);
    if (!p) return [];
    const dignity = DIGNITY_LABELS[computeVedicDignity(p.name, p.signIndex, p.degreeInSign)];
    const detail = exact
      ? [
          `${Math.floor(p.degreeInSign)}° ${p.nakshatraName} (pada ${p.pada})`,
          dignity,
          p.isRetrograde ? "Retrograde" : null,
        ]
          .filter(Boolean)
          .join(" · ")
      : `Ruled by ${p.signLord}`;
    return [
      {
        ...body,
        title: `${p.name} in ${p.signName} (${SIGN_SANSKRIT[p.signIndex]})`,
        detail,
      },
    ];
  });
}

// ---------------------------------------------------------------------------
// Personalised alerts
// ---------------------------------------------------------------------------

export type AlertTone = "good" | "caution" | "info";

export interface CosmicAlert {
  id: string;
  tone: AlertTone;
  text: string;
}

function formatCountdown(ms: number): string {
  const totalMinutes = Math.max(1, Math.round(ms / 60000));
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  if (hours < 48) return `${hours}h ${totalMinutes % 60}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function capitalize(key: string): string {
  return key.charAt(0).toUpperCase() + key.slice(1);
}

const SLOW_PLANETS: readonly TransitPlanetKey[] = ["jupiter", "saturn"];

const SADE_SATI_PHASE: Record<number, string> = { 12: "rising", 1: "peak", 2: "setting" };

/**
 * Three to five short lines: where the Moon is for this chart, Chandrashtama
 * when it applies, the next Moon sign change, and the Jupiter / Saturn
 * backdrop. Houses are counted exactly as the Transit tab does (Lagna and
 * natal Moon); Chandrashtama and the Gochara favorable sets are classical
 * from the natal Moon only.
 */
export function buildCosmicAlerts(snapshot: TransitSnapshot, now: Date): CosmicAlert[] {
  const alerts: CosmicAlert[] = [];
  const moon = snapshot.transits.moon;

  if (moon) {
    const chandrashtama = moon.houseFromMoon === 8;
    alerts.push({
      id: "moon",
      tone: chandrashtama ? "caution" : isFavorableHouse("moon", moon.houseFromMoon) ? "good" : "info",
      text: `Moon is in ${ZODIAC_SIGNS[moon.signIndex]}: your ${ordinal(moon.houseFromLagna)} house, ${ordinal(moon.houseFromMoon)} from your natal Moon.`,
    });

    if (chandrashtama) {
      alerts.push({
        id: "chandrashtama",
        tone: "caution",
        text: "Chandrashtama: the Moon is in your 8th from your natal Moon. Go gently and avoid big decisions.",
      });
    }

    const horizon = new Date(now.getTime() + 3 * 24 * 3600 * 1000);
    const next = calculateMoonIngressSchedule(now, horizon, snapshot.baselines.lagnaSignIndex).find(
      (event) => event.ingressTime.getTime() > now.getTime(),
    );
    if (next) {
      const houseFromMoon = ((next.signIndex - snapshot.baselines.moonSignIndex + 12) % 12) + 1;
      const when = formatCountdown(next.ingressTime.getTime() - now.getTime());
      alerts.push(
        houseFromMoon === 8
          ? {
              id: "ingress",
              tone: "caution",
              text: `Moon enters ${next.signName} in ${when}: Chandrashtama begins (8th from your natal Moon).`,
            }
          : {
              id: "ingress",
              tone: "info",
              text: `Moon enters ${next.signName} in ${when}, your ${ordinal(next.houseFromLagna)} house.`,
            },
      );
    }
  }

  for (const key of SLOW_PLANETS) {
    const p = snapshot.transits[key];
    if (!p) continue;
    const name = capitalize(key);
    const base = `${name} in ${ZODIAC_SIGNS[p.signIndex]}${p.isRetrograde ? " (retrograde)" : ""}, ${ordinal(p.houseFromMoon)} from your Moon`;

    if (key === "saturn" && SADE_SATI_PHASE[p.houseFromMoon]) {
      alerts.push({
        id: key,
        tone: "caution",
        text: `${base}: Sade Sati (${SADE_SATI_PHASE[p.houseFromMoon]} phase).`,
      });
    } else if (isFavorableHouse(key, p.houseFromMoon)) {
      alerts.push(
        p.vedha.isBlocked
          ? {
              id: key,
              tone: "caution",
              text: `${base}: favourable placement, but blocked by Vedha${p.vedha.blockedBy.length ? ` from ${p.vedha.blockedBy.map(capitalize).join(", ")}` : ""}.`,
            }
          : { id: key, tone: "good", text: `${base}: a favourable transit.` },
      );
    } else {
      alerts.push({ id: key, tone: "info", text: `${base}.` });
    }
  }

  return alerts;
}
