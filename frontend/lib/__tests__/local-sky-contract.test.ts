/**
 * @license
 * Copyright (c) 2026 CoffeeWithAstro
 * SPDX-License-Identifier: BUSL-1.1
 */
import {
  parseSkyOverheadBody,
  parseSkyOverheadResponse,
  parseSkyPlaceSearchBody,
  parseSkyPlaceSearchResponse,
  SKY_BODY_ORDER,
  skyTimestampsMatch,
} from "../local-sky-contract";

const REQUEST_AS_OF = "2026-12-28T12:00:00+05:30";
const UTC_AS_OF = "2026-12-28T06:30:00.000Z";
const BODY_NAMES = [
  "Sun",
  "Moon",
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
] as const;

function validBodies(): Array<{
  body: string;
  true_altitude_deg: number;
  azimuth_deg: number;
  above_horizon: boolean;
}> {
  return BODY_NAMES.map((body, index) => ({
    body,
    true_altitude_deg: index - 3,
    azimuth_deg: index * 30,
    above_horizon: index > 3,
  }));
}

function validOverheadResponse() {
  return {
    as_of: "2026-12-28T01:30:00-05:00",
    time_zone_name: "Asia/Kolkata",
    time_display_basis: "selected-place",
    altitude_model: "geometric-sea-level",
    bodies: validBodies(),
  };
}

function validPlace() {
  return {
    label: "Bengaluru, Karnataka, India",
    lat: 12.9716,
    lng: 77.5946,
    place_kind: "locality",
  };
}

describe("local sky contract guards", () => {
  describe("parseSkyPlaceSearchBody", () => {
    it("keeps the query text for canonical normalization by the backend", () => {
      const query = "  Ｆｕｌｌ  width\tMünchen  ";
      expect(parseSkyPlaceSearchBody({ query })).toEqual({ query });
    });

    it.each([
      null,
      [],
      {},
      { query: null },
      { query: 42 },
      { query: true },
      { query: "x" },
      { query: " \t\n " },
      { query: "aa", extra: true },
    ])("rejects a malformed or incomplete body: %p", (body) => {
      expect(parseSkyPlaceSearchBody(body)).toBeNull();
    });

    it("measures whitespace-collapsed Unicode code points rather than UTF-16 units", () => {
      expect(parseSkyPlaceSearchBody({ query: " ".repeat(20) + "ab" + "\t".repeat(20) })).toEqual({
        query: " ".repeat(20) + "ab" + "\t".repeat(20),
      });
      expect(parseSkyPlaceSearchBody({ query: "\u{1F30D}".repeat(120) })).not.toBeNull();
      expect(parseSkyPlaceSearchBody({ query: "\u{1F30D}".repeat(121) })).toBeNull();
    });

    it("uses only structural UTF-16 bounds while backend normalization remains authoritative", () => {
      expect(parseSkyPlaceSearchBody({ query: "\uFB00".repeat(60) })).not.toBeNull();
      expect(parseSkyPlaceSearchBody({ query: "\uFB00".repeat(61) })).not.toBeNull();
      expect(parseSkyPlaceSearchBody({ query: "\uFB00".repeat(121) })).toBeNull();
    });

    it("does not apply an invented browser-only case-fold transformation", () => {
      const query = "İstanbul STRASSE";
      expect(parseSkyPlaceSearchBody({ query })).toEqual({ query });
    });

    it.each(["a\u0085", "\uFEFFa", "ß".repeat(120)])(
      "forwards structurally bounded text unchanged for backend canonical validation: %p",
      (query) => {
        expect(parseSkyPlaceSearchBody({ query })).toEqual({ query });
      },
    );

    it.each(["\uD800ab", "ab\uDC00", "a\uD800\uD800b"])(
      "rejects an unpaired UTF-16 surrogate before backend JSON handling: %p",
      (query) => {
        expect(parseSkyPlaceSearchBody({ query })).toBeNull();
      },
    );
  });

  describe("parseSkyOverheadBody", () => {
    it("accepts an explicit-offset instant and finite boundary coordinates", () => {
      expect(
        parseSkyOverheadBody({ asOf: REQUEST_AS_OF, latitude: -90, longitude: 180 }),
      ).toEqual({ asOf: REQUEST_AS_OF, latitude: -90, longitude: 180 });
    });

    it.each([
      "2026-12-28T12:00:00",
      "2026-12-28",
      1_700_000_000,
      null,
      "2026-13-01T00:00:00Z",
      "2023-02-29T00:00:00Z",
      "2024-02-30T00:00:00Z",
      "2026-12-28T24:00:00Z",
      "2026-12-28T23:60:00Z",
      "2026-12-28T23:59:60Z",
      "2026-12-28T12:00:00+24:00",
      "2000-01-01T00:30:00+01:00",
      "2100-12-31T23:30:00-01:00",
    ])("rejects a naive, impossible, or out-of-range instant: %p", (asOf) => {
      expect(parseSkyOverheadBody({ asOf, latitude: 0, longitude: 0 })).toBeNull();
    });

    it.each([
      "1999-12-31T23:30:00-01:00",
      "2000-01-01T00:00:00Z",
      "2100-12-31T23:59:59Z",
      "2101-01-01T00:30:00+01:00",
    ])("uses the normalized UTC year at supported boundaries: %p", (asOf) => {
      expect(parseSkyOverheadBody({ asOf, latitude: 0, longitude: 0 })).not.toBeNull();
    });

    it.each([
      { latitude: true, longitude: 0 },
      { latitude: 0, longitude: false },
      { latitude: null, longitude: 0 },
      { latitude: "12.9", longitude: 0 },
      { latitude: 0, longitude: "77.5" },
      { latitude: NaN, longitude: 0 },
      { latitude: Infinity, longitude: 0 },
      { latitude: 0, longitude: -Infinity },
      { latitude: -90.01, longitude: 0 },
      { latitude: 90.01, longitude: 0 },
      { latitude: 0, longitude: -180.01 },
      { latitude: 0, longitude: 180.01 },
    ])("rejects invalid coordinates: %p", (coordinates) => {
      expect(parseSkyOverheadBody({ asOf: REQUEST_AS_OF, ...coordinates })).toBeNull();
    });

    it("rejects missing and unknown fields", () => {
      expect(parseSkyOverheadBody({ asOf: REQUEST_AS_OF, latitude: 0 })).toBeNull();
      expect(
        parseSkyOverheadBody({ asOf: REQUEST_AS_OF, latitude: 0, longitude: 0, url: "evil" }),
      ).toBeNull();
    });
  });

  describe("parseSkyPlaceSearchResponse", () => {
    it("maps each snake-case backend candidate to the public DTO", () => {
      expect(
        parseSkyPlaceSearchResponse({
          candidates: [
            validPlace(),
            { ...validPlace(), place_kind: "administrative-area" },
            { ...validPlace(), place_kind: "other" },
          ],
        }),
      ).toEqual({
        candidates: [
          { label: "Bengaluru, Karnataka, India", lat: 12.9716, lng: 77.5946, placeKind: "locality" },
          { label: "Bengaluru, Karnataka, India", lat: 12.9716, lng: 77.5946, placeKind: "administrative-area" },
          { label: "Bengaluru, Karnataka, India", lat: 12.9716, lng: 77.5946, placeKind: "other" },
        ],
      });
    });

    it("returns the backend-trimmed label rather than padded provider text", () => {
      expect(
        parseSkyPlaceSearchResponse({ candidates: [{ ...validPlace(), label: "  Bengaluru  " }] }),
      ).toEqual({
        candidates: [{ label: "Bengaluru", lat: 12.9716, lng: 77.5946, placeKind: "locality" }],
      });
    });

    it("accepts an empty result and exactly five candidates", () => {
      expect(parseSkyPlaceSearchResponse({ candidates: [] })).toEqual({ candidates: [] });
      expect(
        parseSkyPlaceSearchResponse({ candidates: Array.from({ length: 5 }, validPlace) }),
      ).not.toBeNull();
    });

    it.each([
      null,
      [],
      {},
      { candidates: null },
      { candidates: {} },
      { candidates: Array.from({ length: 6 }, validPlace) },
      { candidates: [{ ...validPlace(), label: "" }] },
      { candidates: [{ ...validPlace(), label: "   " }] },
      { candidates: [{ ...validPlace(), label: "a".repeat(301) }] },
      { candidates: [{ ...validPlace(), label: 1 }] },
      { candidates: [{ ...validPlace(), lat: NaN }] },
      { candidates: [{ ...validPlace(), lat: 91 }] },
      { candidates: [{ ...validPlace(), lng: -181 }] },
      { candidates: [{ ...validPlace(), lat: "12.9" }] },
      { candidates: [{ ...validPlace(), place_kind: "city" }] },
      { candidates: [{ ...validPlace(), recipient: "private-data" }] },
      { candidates: [{ ...validPlace(), lat: undefined }] },
      { candidates: [validPlace()], extra: [] },
    ])("rejects untrusted provider output: %p", (body) => {
      expect(parseSkyPlaceSearchResponse(body)).toBeNull();
    });
  });

  describe("parseSkyOverheadResponse", () => {
    it("maps an offset-equivalent backend response to normalized UTC camel-case data", () => {
      expect(parseSkyOverheadResponse(validOverheadResponse(), REQUEST_AS_OF)).toEqual({
        asOf: UTC_AS_OF,
        timeZoneName: "Asia/Kolkata",
        timeDisplayBasis: "selected-place",
        altitudeModel: "geometric-sea-level",
        bodies: BODY_NAMES.map((body, index) => ({
          body,
          trueAltitudeDeg: index - 3,
          azimuthDeg: index * 30,
          aboveHorizon: index > 3,
        })),
      });
      expect(SKY_BODY_ORDER).toEqual(BODY_NAMES);
    });

    it("accepts UTC fallback only with a null timezone", () => {
      expect(
        parseSkyOverheadResponse(
          { ...validOverheadResponse(), time_zone_name: null, time_display_basis: "utc-fallback" },
          REQUEST_AS_OF,
        ),
      ).toMatchObject({ asOf: UTC_AS_OF, timeZoneName: null, timeDisplayBasis: "utc-fallback" });
    });

    it.each([
      { time_zone_name: null, time_display_basis: "selected-place" },
      { time_zone_name: "Asia/Kolkata", time_display_basis: "utc-fallback" },
      { time_zone_name: "", time_display_basis: "selected-place" },
      { time_zone_name: "Not a timezone", time_display_basis: "selected-place" },
      { time_zone_name: 5, time_display_basis: "selected-place" },
    ])("rejects an invalid timezone and display-basis relationship: %p", (patch) => {
      expect(
        parseSkyOverheadResponse({ ...validOverheadResponse(), ...patch }, REQUEST_AS_OF),
      ).toBeNull();
    });

    it("rejects a different instant even when its timestamp is otherwise valid", () => {
      expect(
        parseSkyOverheadResponse(
          { ...validOverheadResponse(), as_of: "2026-12-28T06:30:00.001Z" },
          REQUEST_AS_OF,
        ),
      ).toBeNull();
      expect(parseSkyOverheadResponse(validOverheadResponse(), "not-a-time")).toBeNull();
    });

    it("rejects a response with naive, impossible, or out-of-range timestamps", () => {
      for (const as_of of [
        "2026-12-28T06:30:00",
        "2026-02-30T06:30:00Z",
        "1999-12-31T23:59:59Z",
      ]) {
        expect(parseSkyOverheadResponse({ ...validOverheadResponse(), as_of }, REQUEST_AS_OF)).toBeNull();
      }
    });

    it.each(["body", "true_altitude_deg", "azimuth_deg", "above_horizon"])(
      "rejects a missing body field: %s",
      (field) => {
        const bodies = validBodies();
        const original: Record<string, unknown> = { ...bodies[0] };
        delete original[field];
        bodies[0] = original as (typeof bodies)[number];
        expect(
          parseSkyOverheadResponse({ ...validOverheadResponse(), bodies }, REQUEST_AS_OF),
        ).toBeNull();
      },
    );

    it("rejects duplicate and wrong-order physical bodies", () => {
      const duplicate = validBodies();
      duplicate[1] = { ...duplicate[1], body: "Sun" };
      const reordered = validBodies();
      [reordered[0], reordered[1]] = [reordered[1], reordered[0]];
      for (const bodies of [duplicate, reordered]) {
        expect(
          parseSkyOverheadResponse({ ...validOverheadResponse(), bodies }, REQUEST_AS_OF),
        ).toBeNull();
      }
    });

    it.each([
      { body: "Rahu" },
      { body: 1 },
      { true_altitude_deg: NaN },
      { true_altitude_deg: Infinity },
      { true_altitude_deg: -90.1 },
      { true_altitude_deg: 90.1 },
      { true_altitude_deg: "12.2" },
      { azimuth_deg: -0.01 },
      { azimuth_deg: 360 },
      { azimuth_deg: NaN },
      { above_horizon: "true" },
      { above_horizon: 1 },
    ])("rejects invalid body names, types, and numeric bounds: %p", (patch) => {
      const bodies = validBodies();
      bodies[0] = { ...bodies[0], ...patch } as (typeof bodies)[number];
      expect(
        parseSkyOverheadResponse({ ...validOverheadResponse(), bodies }, REQUEST_AS_OF),
      ).toBeNull();
    });

    it("requires horizon state to agree with the strict true-altitude comparison", () => {
      for (const [true_altitude_deg, above_horizon] of [
        [0, true],
        [-1, true],
        [1, false],
      ] as const) {
        const bodies = validBodies();
        bodies[0] = { ...bodies[0], true_altitude_deg, above_horizon };
        expect(
          parseSkyOverheadResponse({ ...validOverheadResponse(), bodies }, REQUEST_AS_OF),
        ).toBeNull();
      }
    });

    it("rejects missing, extra, malformed, and incorrect-model response fields", () => {
      const { bodies: _missing, ...withoutBodies } = validOverheadResponse();
      const cases: unknown[] = [
        null,
        [],
        withoutBodies,
        { ...validOverheadResponse(), bodies: validBodies().slice(0, 6) },
        { ...validOverheadResponse(), bodies: [...validBodies(), ...validBodies().slice(0, 1)] },
        { ...validOverheadResponse(), altitude_model: "apparent-refraction" },
        { ...validOverheadResponse(), recipient: "private-data" },
      ];
      for (const body of cases) {
        expect(parseSkyOverheadResponse(body, REQUEST_AS_OF)).toBeNull();
      }
    });

    it("bounds every parsed body string as well as its fixed enum values", () => {
      const bodies = validBodies().slice();
      bodies[0] = { ...bodies[0], body: "S".repeat(1000) };
      expect(
        parseSkyOverheadResponse({ ...validOverheadResponse(), bodies }, REQUEST_AS_OF),
      ).toBeNull();
    });
  });

  describe("precision-preserving sky timestamps", () => {
    it("accepts equivalent offsets with identical microseconds and preserves response precision", () => {
      const requested = "2026-12-28T01:30:00.123456-05:00";
      expect(skyTimestampsMatch(requested, "2026-12-28T06:30:00.123456Z")).toBe(true);
      expect(
        parseSkyOverheadResponse(
          { ...validOverheadResponse(), as_of: "2026-12-28T06:30:00.123456+00:00" },
          requested,
        ),
      ).toMatchObject({ asOf: "2026-12-28T06:30:00.123456Z" });
    });

    it("rejects a one-microsecond difference hidden by Date.parse", () => {
      const requested = "2026-12-28T06:30:00.123456Z";
      expect(skyTimestampsMatch(requested, "2026-12-28T06:30:00.123999Z")).toBe(false);
      expect(
        parseSkyOverheadResponse(
          { ...validOverheadResponse(), as_of: "2026-12-28T06:30:00.123999Z" },
          requested,
        ),
      ).toBeNull();
    });

    it("rejects unsupported greater-than-microsecond precision consistently", () => {
      const requested = "2026-12-28T06:30:00.1234567Z";
      expect(parseSkyOverheadBody({ asOf: requested, latitude: 0, longitude: 0 })).toBeNull();
      expect(skyTimestampsMatch(requested, requested)).toBe(false);
      expect(
        parseSkyOverheadResponse(
          { ...validOverheadResponse(), as_of: requested },
          "2026-12-28T06:30:00.123456Z",
        ),
      ).toBeNull();
    });

    it("does not alias a civil year below 100 through Date.UTC's 1900 remap", () => {
      expect(
        skyTimestampsMatch(
          "0099-12-31T23:59:59-23:59",
          "2000-01-01T23:58:59.000Z",
        ),
      ).toBe(false);
    });

    it.each([
      ["0099-12-31T23:59:59-23:59", false],
      ["1999-12-31T23:59:59-23:59", true],
      ["1999-12-31T23:59:59.999999-01:00", true],
      ["1999-12-31T23:59:59.999999Z", false],
      ["2100-12-31T23:59:59.999999Z", true],
      ["2101-01-01T00:00:00.000000+00:01", true],
      ["2101-01-01T00:00:00.000001Z", false],
    ])("uses micro precision at UTC year boundaries: %s", (timestamp, valid) => {
      expect(parseSkyOverheadBody({ asOf: timestamp, latitude: 0, longitude: 0 }) !== null).toBe(valid);
    });
  });
});
