/**
 * @license
 * Copyright (c) 2026 CoffeeWithAstro
 * SPDX-License-Identifier: BUSL-1.1
 */

/** The physical bodies and display order are part of the public sky contract. */
export const SKY_BODY_ORDER = [
  "Sun",
  "Moon",
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
] as const;

export type SkyBodyName = (typeof SKY_BODY_ORDER)[number];
export type SkyPlaceKind = "locality" | "administrative-area" | "other";
export type SkyTimeDisplayBasis = "selected-place" | "utc-fallback";

export interface SkyPlace {
  label: string;
  lat: number;
  lng: number;
  placeKind: SkyPlaceKind;
}

export interface SkyPlaceSearchBody {
  query: string;
}

export interface SkyPlaceSearchResponse {
  candidates: SkyPlace[];
}

export interface SkyOverheadBody {
  asOf: string;
  latitude: number;
  longitude: number;
}

export interface SkyOverheadPosition {
  body: SkyBodyName;
  trueAltitudeDeg: number;
  azimuthDeg: number;
  aboveHorizon: boolean;
}

export interface SkyOverheadResponse {
  asOf: string;
  timeZoneName: string | null;
  timeDisplayBasis: SkyTimeDisplayBasis;
  altitudeModel: "geometric-sea-level";
  bodies: [
    SkyOverheadPosition,
    SkyOverheadPosition,
    SkyOverheadPosition,
    SkyOverheadPosition,
    SkyOverheadPosition,
    SkyOverheadPosition,
    SkyOverheadPosition,
  ];
}

const PLACE_KEYS = ["label", "lat", "lng", "place_kind"] as const;
const OVERHEAD_BODY_KEYS = ["asOf", "latitude", "longitude"] as const;
const OVERHEAD_RESPONSE_KEYS = [
  "as_of",
  "time_zone_name",
  "time_display_basis",
  "altitude_model",
  "bodies",
] as const;
const POSITION_KEYS = ["body", "true_altitude_deg", "azimuth_deg", "above_horizon"] as const;
const INSTANT_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})$/;
const TIME_ZONE_PATTERN = /^[A-Za-z0-9._+-]+(?:\/[A-Za-z0-9._+-]+)*$/;

function exactRecord(value: unknown, keys: readonly string[]): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const actualKeys = Object.keys(record);
  if (actualKeys.length !== keys.length) return null;
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(record, key)) return null;
  }
  return record;
}

function codePointLength(value: string): number {
  return Array.from(value).length;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isLatitude(value: unknown): value is number {
  return isFiniteNumber(value) && value >= -90 && value <= 90;
}

function isLongitude(value: unknown): value is number {
  return isFiniteNumber(value) && value >= -180 && value <= 180;
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function validCalendarDay(year: number, month: number, day: number): boolean {
  const monthLengths = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return month >= 1 && month <= 12 && day >= 1 && day <= monthLengths[month - 1];
}

interface ParsedSkyInstant {
  epochMicros: number;
  normalizedAsOf: string;
}

/** Parse real calendar time without losing fractional precision in Date.parse. */
function parseSupportedInstant(value: unknown): ParsedSkyInstant | null {
  if (typeof value !== "string") return null;
  const match = INSTANT_PATTERN.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const fraction = match[7];
  const offset = match[8];
  if (!validCalendarDay(year, month, day) || hour > 23 || minute > 59 || second > 59) {
    return null;
  }

  let offsetSeconds = 0;
  if (offset !== "Z") {
    const offsetHour = Number(offset.slice(1, 3));
    const offsetMinute = Number(offset.slice(4, 6));
    if (offsetHour > 23 || offsetMinute > 59) return null;
    offsetSeconds = (offsetHour * 60 + offsetMinute) * 60;
    if (offset.startsWith("-")) offsetSeconds = -offsetSeconds;
  }

  // Date.UTC remaps civil years 0–99 to 1900–1999; setUTCFullYear does not.
  const civilDate = new Date(0);
  civilDate.setUTCFullYear(year, month - 1, day);
  civilDate.setUTCHours(hour, minute, second, 0);
  const wholeSecondUtcMs = civilDate.getTime() - offsetSeconds * 1000;
  const utcDate = new Date(wholeSecondUtcMs);
  const utcYear = utcDate.getUTCFullYear();
  if (!Number.isFinite(wholeSecondUtcMs) || utcYear < 2000 || utcYear > 2100) return null;

  const microseconds = Number((fraction ?? "").padEnd(6, "0"));
  const epochMicros = (wholeSecondUtcMs / 1000) * 1_000_000 + microseconds;
  if (!Number.isSafeInteger(epochMicros)) return null;

  const utcWholeSecond = utcDate.toISOString();
  const normalizedAsOf =
    fraction === undefined
      ? utcWholeSecond
      : `${utcWholeSecond.slice(0, -5)}.${fraction.padEnd(6, "0")}Z`;
  return { epochMicros, normalizedAsOf };
}

export function skyTimestampsMatch(left: string, right: string): boolean {
  const parsedLeft = parseSupportedInstant(left);
  const parsedRight = parseSupportedInstant(right);
  return parsedLeft !== null && parsedRight !== null && parsedLeft.epochMicros === parsedRight.epochMicros;
}

function isValidIanaTimeZone(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 100 ||
    !TIME_ZONE_PATTERN.test(value)
  ) {
    return false;
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(0);
    return true;
  } catch {
    return false;
  }
}

/**
 * Check structural UTF-16 bounds without replacing the backend's NFKC/case-fold
 * canonicalization. Original accepted text is forwarded unchanged.
 */
function hasWellFormedUtf16(query: string): boolean {
  for (let index = 0; index < query.length; index += 1) {
    const codeUnit = query.charCodeAt(index);
    if (codeUnit >= 0xd800 && codeUnit <= 0xdbff) {
      const next = query.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      index += 1;
    } else if (codeUnit >= 0xdc00 && codeUnit <= 0xdfff) {
      return false;
    }
  }
  return true;
}

function hasSupportedQueryLength(query: string): boolean {
  if (!hasWellFormedUtf16(query)) return false;
  if (/^[ \t\r\n]*$/.test(query)) return false;
  return query.length >= 2 && codePointLength(query) <= 120;
}

export function parseSkyPlaceSearchBody(value: unknown): SkyPlaceSearchBody | null {
  const record = exactRecord(value, ["query"]);
  if (!record || typeof record.query !== "string" || !hasSupportedQueryLength(record.query)) {
    return null;
  }
  return { query: record.query };
}

export function parseSkyOverheadBody(value: unknown): SkyOverheadBody | null {
  const record = exactRecord(value, OVERHEAD_BODY_KEYS);
  if (
    !record ||
    parseSupportedInstant(record.asOf) === null ||
    !isLatitude(record.latitude) ||
    !isLongitude(record.longitude)
  ) {
    return null;
  }
  return {
    asOf: record.asOf as string,
    latitude: record.latitude,
    longitude: record.longitude,
  };
}

function parsePlace(value: unknown): SkyPlace | null {
  const record = exactRecord(value, PLACE_KEYS);
  if (!record) return null;
  const { label, lat, lng, place_kind: placeKind } = record;
  const trimmedLabel = typeof label === "string" ? label.trim() : "";
  if (
    typeof label !== "string" ||
    codePointLength(trimmedLabel) < 1 ||
    codePointLength(trimmedLabel) > 300 ||
    !isLatitude(lat) ||
    !isLongitude(lng) ||
    (placeKind !== "locality" && placeKind !== "administrative-area" && placeKind !== "other")
  ) {
    return null;
  }
  return { label: trimmedLabel, lat, lng, placeKind };
}

export function parseSkyPlaceSearchResponse(value: unknown): SkyPlaceSearchResponse | null {
  const record = exactRecord(value, ["candidates"]);
  if (!record || !Array.isArray(record.candidates) || record.candidates.length > 5) return null;
  const candidates: SkyPlace[] = [];
  for (const candidate of record.candidates) {
    const parsed = parsePlace(candidate);
    if (!parsed) return null;
    candidates.push(parsed);
  }
  return { candidates };
}

function parsePosition(value: unknown, expectedBody: SkyBodyName): SkyOverheadPosition | null {
  const record = exactRecord(value, POSITION_KEYS);
  if (!record) return null;
  const trueAltitude = record.true_altitude_deg;
  const azimuth = record.azimuth_deg;
  const aboveHorizon = record.above_horizon;
  if (
    record.body !== expectedBody ||
    !isFiniteNumber(trueAltitude) ||
    trueAltitude < -90 ||
    trueAltitude > 90 ||
    !isFiniteNumber(azimuth) ||
    azimuth < 0 ||
    azimuth >= 360 ||
    typeof aboveHorizon !== "boolean" ||
    aboveHorizon !== (trueAltitude > 0)
  ) {
    return null;
  }
  return {
    body: expectedBody,
    trueAltitudeDeg: trueAltitude,
    azimuthDeg: azimuth,
    aboveHorizon,
  };
}

export function parseSkyOverheadResponse(
  value: unknown,
  requestedAsOf: string,
): SkyOverheadResponse | null {
  const record = exactRecord(value, OVERHEAD_RESPONSE_KEYS);
  if (!record) return null;

  const requestedInstant = parseSupportedInstant(requestedAsOf);
  const responseInstant = parseSupportedInstant(record.as_of);
  if (
    requestedInstant === null ||
    responseInstant === null ||
    requestedInstant.epochMicros !== responseInstant.epochMicros
  ) {
    return null;
  }

  const timeZoneName = record.time_zone_name;
  const timeDisplayBasis = record.time_display_basis;
  if (
    record.altitude_model !== "geometric-sea-level" ||
    !Array.isArray(record.bodies) ||
    record.bodies.length !== SKY_BODY_ORDER.length
  ) {
    return null;
  }

  let validatedTimeZoneName: string | null;
  if (timeDisplayBasis === "selected-place") {
    if (!isValidIanaTimeZone(timeZoneName)) return null;
    validatedTimeZoneName = timeZoneName;
  } else if (timeDisplayBasis === "utc-fallback") {
    if (timeZoneName !== null) return null;
    validatedTimeZoneName = null;
  } else {
    return null;
  }

  const positions: SkyOverheadPosition[] = [];
  for (const [index, expectedBody] of SKY_BODY_ORDER.entries()) {
    const parsed = parsePosition(record.bodies[index], expectedBody);
    if (!parsed) return null;
    positions.push(parsed);
  }

  return {
    asOf: responseInstant.normalizedAsOf,
    timeZoneName: validatedTimeZoneName,
    timeDisplayBasis,
    altitudeModel: "geometric-sea-level",
    bodies: positions as SkyOverheadResponse["bodies"],
  };
}
