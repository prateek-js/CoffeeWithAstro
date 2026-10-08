// Verbatim copy of frontend/lib/transit-snapshot.ts - keep in sync.
/**
 * Client side of the backend `GET /transit-snapshot/{kundli_id}` contract.
 *
 * The backend answers in 1-based sign ids and snake_case; this module is the
 * only place that converts to the 0-based, camelCase shapes used everywhere
 * else in the frontend.
 */

import { buildPlanetPosition, type PlanetaryPosition } from "@/lib/moon-transit-engine";
import {
  planetKey,
  type DashaRole,
  type TransitConflict,
  type TransitPlanetKey,
  type VedhaResult,
} from "@/lib/transit-lenses";

export interface RawSnapshotPlanet {
  current_sign_id: number;
  house_from_lagna: number;
  house_from_moon: number;
  is_retrograde: boolean;
  longitude: number;
  degree_in_sign: number;
  bav_score: number | null;
  vedha: { is_blocked: boolean; vedha_house: number | null; blocked_by: string[] };
  dasha_role: DashaRole | null;
  interpretation: {
    lagna_favorable: boolean;
    moon_favorable: boolean;
    conflict: TransitConflict | null;
  };
}

export interface RawTransitSnapshot {
  timestamp: number;
  baselines: {
    lagna_sign_id: number;
    moon_sign_id: number;
    lagna_degree: number;
    moon_degree: number;
  };
  dasha: { maha_lord: string | null; antar_lord: string | null };
  transits: Record<string, RawSnapshotPlanet>;
}

export interface SnapshotPlanet {
  signIndex: number;
  houseFromLagna: number;
  houseFromMoon: number;
  isRetrograde: boolean;
  longitude: number;
  degreeInSign: number;
  bavScore: number | null;
  vedha: VedhaResult;
  dashaRole: DashaRole | null;
}

export interface TransitSnapshot {
  timestamp: number;
  baselines: {
    lagnaSignIndex: number;
    moonSignIndex: number;
    lagnaDegree: number;
    moonDegree: number;
  };
  dasha: { maha: TransitPlanetKey | null; antar: TransitPlanetKey | null };
  transits: Partial<Record<TransitPlanetKey, SnapshotPlanet>>;
}

/** Unix seconds, floored to the minute: the resolution snapshots are requested and matched at. */
export function snapshotTimestamp(date: Date): number {
  return Math.floor(date.getTime() / 60000) * 60;
}

export function parseTransitSnapshot(raw: RawTransitSnapshot): TransitSnapshot {
  const transits: Partial<Record<TransitPlanetKey, SnapshotPlanet>> = {};
  for (const [name, planet] of Object.entries(raw.transits ?? {})) {
    const key = planetKey(name);
    if (!key) continue;
    transits[key] = {
      signIndex: planet.current_sign_id - 1,
      houseFromLagna: planet.house_from_lagna,
      houseFromMoon: planet.house_from_moon,
      isRetrograde: planet.is_retrograde,
      longitude: planet.longitude,
      degreeInSign: planet.degree_in_sign,
      bavScore: planet.bav_score,
      vedha: {
        isBlocked: planet.vedha.is_blocked,
        vedhaHouse: planet.vedha.vedha_house,
        blockedBy: planet.vedha.blocked_by.flatMap((other) => {
          const otherKey = planetKey(other);
          return otherKey ? [otherKey] : [];
        }),
      },
      dashaRole: planet.dasha_role,
    };
  }

  return {
    timestamp: raw.timestamp,
    baselines: {
      lagnaSignIndex: raw.baselines.lagna_sign_id - 1,
      moonSignIndex: raw.baselines.moon_sign_id - 1,
      lagnaDegree: raw.baselines.lagna_degree,
      moonDegree: raw.baselines.moon_degree,
    },
    dasha: {
      maha: raw.dasha?.maha_lord ? planetKey(raw.dasha.maha_lord) : null,
      antar: raw.dasha?.antar_lord ? planetKey(raw.dasha.antar_lord) : null,
    },
    transits,
  };
}

/**
 * Re-expresses each engine planet at the snapshot's (Swiss Ephemeris)
 * longitude and retrograde flag. Speed is kept from the engine; the snapshot
 * does not carry it. Planets absent from the snapshot are left untouched.
 */
export function applySnapshotToPositions(
  positions: readonly PlanetaryPosition[],
  snapshot: TransitSnapshot,
  referenceSignIndex: number,
): PlanetaryPosition[] {
  return positions.map((position) => {
    const key = planetKey(position.name);
    const exact = key ? snapshot.transits[key] : undefined;
    if (!exact) return position;
    return buildPlanetPosition(
      position.name,
      position.symbol,
      exact.longitude,
      position.speed,
      exact.isRetrograde,
      referenceSignIndex,
    );
  });
}
