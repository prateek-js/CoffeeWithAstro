/**
 * @license
 * Copyright (c) 2026 CoffeeWithAstro
 * SPDX-License-Identifier: BUSL-1.1
 */

import type { SkyOverheadPosition, SkyOverheadResponse, SkyPlace } from "@/lib/local-sky-contract";

export const UTC_FALLBACK_WARNING = "Local timezone unavailable; displaying UTC";

const COMPASS_DIRECTIONS = [
  "N",
  "NNE",
  "NE",
  "ENE",
  "E",
  "ESE",
  "SE",
  "SSE",
  "S",
  "SSW",
  "SW",
  "WSW",
  "W",
  "WNW",
  "NW",
  "NNW",
] as const;

/** Includes coordinates/kind as well as the label so duplicate names cannot share request identity. */
export function skyPlaceKey(place: SkyPlace): string {
  return JSON.stringify([place.label, place.lat, place.lng, place.placeKind]);
}

function roundedCoordinate(value: number): string {
  return Math.abs(value).toFixed(4);
}

export function formatObserverCoordinates(latitude: number, longitude: number): string {
  const latitudeHemisphere = latitude < 0 ? "S" : "N";
  const longitudeHemisphere = longitude < 0 ? "W" : "E";
  return `${roundedCoordinate(latitude)}° ${latitudeHemisphere}, ${roundedCoordinate(longitude)}° ${longitudeHemisphere}`;
}

export function getPlacePrecisionNote(place: SkyPlace): string | null {
  if (place.placeKind === "administrative-area") {
    return "Provider representative point; not representative of the entire region.";
  }
  if (place.placeKind === "other") {
    return "Provider representative point; precise locality centre not confirmed.";
  }
  return null;
}

export function compassDirection(azimuthDeg: number): string {
  const normalized = ((azimuthDeg % 360) + 360) % 360;
  const index = Math.round(normalized / 22.5) % COMPASS_DIRECTIONS.length;
  return COMPASS_DIRECTIONS[index];
}

export function formatCompassBearing(azimuthDeg: number): string {
  const rounded = Number(azimuthDeg.toFixed(1));
  const displayBearing = ((rounded % 360) + 360) % 360;
  return `${compassDirection(azimuthDeg)} (${displayBearing.toFixed(1)}°)`;
}

export function formatSignedDegrees(value: number): string {
  if (Object.is(value, -0) || value === 0) return "0.0°";
  return `${value > 0 ? "+" : ""}${value.toFixed(1)}°`;
}

export function formatHorizonState(
  position: Pick<SkyOverheadPosition, "trueAltitudeDeg" | "aboveHorizon">,
): string {
  return `${formatSignedDegrees(position.trueAltitudeDeg)} ${position.aboveHorizon ? "above" : "below"} horizon`;
}

export function formatSkyLocalTime(payload: SkyOverheadResponse): {
  text: string;
  timeZone: string;
  warning: string | null;
} {
  const fallback = payload.timeDisplayBasis === "utc-fallback";
  const timeZone = fallback ? "UTC" : payload.timeZoneName ?? "UTC";
  const text = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZone,
    timeZoneName: "short",
  }).format(new Date(payload.asOf));
  return { text, timeZone, warning: fallback ? UTC_FALLBACK_WARNING : null };
}
