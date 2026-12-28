"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import {
  SKY_BODY_ORDER,
  skyTimestampsMatch,
  type SkyOverheadPosition,
  type SkyOverheadResponse,
  type SkyPlace,
} from "@/lib/local-sky-contract";
import { skyPlaceKey } from "@/lib/local-sky-present";

export const OVERHEAD_SCRUB_DEBOUNCE_MS = 250;

interface OverheadSkyOptions {
  place: SkyPlace | null;
  asOf: Date | null;
  isLive: boolean;
  targetRef: RefObject<HTMLElement | null>;
  /** Explicit recovery for a failed pinned instant; ordinary unchanged renders never retry. */
  retryToken?: number;
}

interface OverheadSkyDerivedState {
  payload: SkyOverheadResponse | null;
  isUpdating: boolean;
  error: string | null;
}

interface OverheadSkyState extends OverheadSkyDerivedState {
  /** Exact current selected-place/shared-date target, exposed only while actively updating. */
  requestedAsOf: string | null;
}

interface OverheadSkyRequestState extends OverheadSkyDerivedState {
  /** The selected place and actual response outcome which own the stored data/error. */
  ownerKey: string | null;
  outcomeKey: string | null;
  /** Full place+instant identity of the currently issued/debounced attempt. */
  pendingKey: string | null;
}

const EMPTY_STATE: OverheadSkyRequestState = {
  payload: null,
  isUpdating: false,
  error: null,
  ownerKey: null,
  outcomeKey: null,
  pendingKey: null,
};

function deriveOverheadView(
  state: OverheadSkyRequestState,
  placeKey: string | null,
  requestKey: string | null,
  eligible: boolean,
): OverheadSkyDerivedState {
  if (placeKey === null || requestKey === null) {
    return { payload: null, isUpdating: false, error: null };
  }
  const ownsOutcome = state.ownerKey === placeKey && state.outcomeKey === requestKey;
  const pendingCurrent = state.pendingKey === requestKey;

  // This is intentionally computed before the passive effect can reset anything:
  // a new owner cannot inherit data/error, while same-owner old rows are already
  // visibly updating on the first commit with their original payload timestamp.
  if (eligible && (!ownsOutcome || pendingCurrent)) {
    return {
      payload: state.ownerKey === placeKey ? state.payload : null,
      isUpdating: true,
      error: null,
    };
  }
  if (ownsOutcome) {
    return { payload: state.payload, isUpdating: false, error: state.error };
  }
  return { payload: null, isUpdating: false, error: null };
}
const MALFORMED_ERROR = "The local sky returned an unreadable result. Try again.";
const UNAVAILABLE_ERROR = "The local sky is temporarily unavailable. Try again.";
const NETWORK_ERROR = "The local sky could not finish updating. Check your connection and try again.";

function exactRecord(value: unknown, keys: readonly string[]): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  return Object.keys(record).length === keys.length && keys.every((key) => key in record) ? record : null;
}

function finiteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function validTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > 100) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(0);
    return true;
  } catch {
    return false;
  }
}

function parseClientPosition(value: unknown, index: number): SkyOverheadPosition | null {
  const record = exactRecord(value, ["body", "trueAltitudeDeg", "azimuthDeg", "aboveHorizon"]);
  if (!record) return null;
  const body = SKY_BODY_ORDER[index];
  const altitude = record.trueAltitudeDeg;
  const azimuth = record.azimuthDeg;
  if (
    record.body !== body ||
    !finiteNumber(altitude) ||
    altitude < -90 ||
    altitude > 90 ||
    !finiteNumber(azimuth) ||
    azimuth < 0 ||
    azimuth >= 360 ||
    record.aboveHorizon !== (altitude > 0)
  ) {
    return null;
  }
  return { body, trueAltitudeDeg: altitude, azimuthDeg: azimuth, aboveHorizon: altitude > 0 };
}

/** Strict guard for the camelCase DTO returned by the approved Next proxy. */
function parseClientOverheadResponse(value: unknown, requestedAsOf: string): SkyOverheadResponse | null {
  const record = exactRecord(value, [
    "asOf",
    "timeZoneName",
    "timeDisplayBasis",
    "altitudeModel",
    "bodies",
  ]);
  if (
    !record ||
    typeof record.asOf !== "string" ||
    !skyTimestampsMatch(record.asOf, requestedAsOf) ||
    record.altitudeModel !== "geometric-sea-level" ||
    !Array.isArray(record.bodies) ||
    record.bodies.length !== SKY_BODY_ORDER.length
  ) {
    return null;
  }

  if (record.timeDisplayBasis === "selected-place") {
    if (!validTimeZone(record.timeZoneName)) return null;
  } else if (record.timeDisplayBasis === "utc-fallback") {
    if (record.timeZoneName !== null) return null;
  } else {
    return null;
  }

  const bodies: SkyOverheadPosition[] = [];
  for (let index = 0; index < SKY_BODY_ORDER.length; index += 1) {
    const position = parseClientPosition(record.bodies[index], index);
    if (position === null) return null;
    bodies.push(position);
  }

  return {
    asOf: record.asOf,
    timeZoneName: record.timeZoneName as string | null,
    timeDisplayBasis: record.timeDisplayBasis,
    altitudeModel: "geometric-sea-level",
    bodies: bodies as SkyOverheadResponse["bodies"],
  };
}

function responseError(status: number): string {
  if (status === 429) return "Too many local-sky requests are arriving right now. Wait a moment and try again.";
  if (status === 500 || status === 502 || status === 503) return UNAVAILABLE_ERROR;
  return "The local sky request was rejected. Try again.";
}

export function useOverheadSky({
  place,
  asOf,
  isLive,
  targetRef,
  retryToken = 0,
}: OverheadSkyOptions): OverheadSkyState {
  const [isIntersecting, setIsIntersecting] = useState(false);
  const [documentVisible, setDocumentVisible] = useState(false);
  const [state, setState] = useState<OverheadSkyRequestState>(EMPTY_STATE);
  const abortRef = useRef<AbortController | null>(null);
  const sequenceRef = useRef(0);
  const previousPlaceKeyRef = useRef<string | null>(null);
  const settledRequestKeyRef = useRef<string | null>(null);

  const placeKey = place === null ? null : skyPlaceKey(place);
  const latitude = place?.lat ?? null;
  const longitude = place?.lng ?? null;
  const asOfIso = asOf?.toISOString() ?? null;

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") {
      setIsIntersecting(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]) setIsIntersecting(entries[0].isIntersecting);
      },
      { rootMargin: "80px" },
    );
    const target = targetRef.current;
    if (target !== null) {
      observer.observe(target);
    } else {
      setIsIntersecting(true);
    }
    return () => observer.disconnect();
  }, [targetRef]);

  useEffect(() => {
    const updateVisibility = () => setDocumentVisible(!document.hidden);
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    return () => document.removeEventListener("visibilitychange", updateVisibility);
  }, []);

  useEffect(() => {
    if (placeKey === null || latitude === null || longitude === null || asOfIso === null) {
      previousPlaceKeyRef.current = null;
      settledRequestKeyRef.current = null;
      setState(EMPTY_STATE);
      return;
    }
    if (!isIntersecting || !documentVisible) {
      if (previousPlaceKeyRef.current !== placeKey) {
        settledRequestKeyRef.current = null;
        setState(EMPTY_STATE);
      } else {
        setState((current) => ({ ...current, isUpdating: false, pendingKey: null }));
      }
      return;
    }

    const requestKey = `${placeKey}\u0000${asOfIso}`;
    const changedPlace = previousPlaceKeyRef.current !== placeKey;
    previousPlaceKeyRef.current = placeKey;
    if (settledRequestKeyRef.current === requestKey && !changedPlace) {
      setState((current) => ({ ...current, isUpdating: false, error: null, pendingKey: null }));
      return;
    }
    if (changedPlace) settledRequestKeyRef.current = null;

    setState((current) => ({
      payload: changedPlace ? null : current.payload,
      isUpdating: true,
      error: null,
      ownerKey: changedPlace ? null : current.ownerKey,
      outcomeKey: changedPlace ? null : current.outcomeKey,
      pendingKey: requestKey,
    }));

    const sequence = sequenceRef.current + 1;
    sequenceRef.current = sequence;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const request = async () => {
      try {
        const response = await fetch("/api/sky/overhead", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ asOf: asOfIso, latitude, longitude }),
          cache: "no-store",
          signal: controller.signal,
        });
        let value: unknown;
        try {
          value = await response.json();
        } catch {
          if (sequence === sequenceRef.current) {
            settledRequestKeyRef.current = null;
            setState({
              payload: null,
              isUpdating: false,
              error: MALFORMED_ERROR,
              ownerKey: placeKey,
              outcomeKey: requestKey,
              pendingKey: null,
            });
          }
          return;
        }
        if (sequence !== sequenceRef.current) return;

        if (response.status !== 200) {
          settledRequestKeyRef.current = null;
          setState({
            payload: null,
            isUpdating: false,
            error: responseError(response.status),
            ownerKey: placeKey,
            outcomeKey: requestKey,
            pendingKey: null,
          });
          return;
        }
        const parsed = parseClientOverheadResponse(value, asOfIso);
        if (parsed === null) {
          settledRequestKeyRef.current = null;
          setState({
            payload: null,
            isUpdating: false,
            error: MALFORMED_ERROR,
            ownerKey: placeKey,
            outcomeKey: requestKey,
            pendingKey: null,
          });
          return;
        }
        settledRequestKeyRef.current = requestKey;
        setState({
          payload: parsed,
          isUpdating: false,
          error: null,
          ownerKey: placeKey,
          outcomeKey: requestKey,
          pendingKey: null,
        });
      } catch {
        if (sequence !== sequenceRef.current) return;
        settledRequestKeyRef.current = null;
        setState({
          payload: null,
          isUpdating: false,
          error: NETWORK_ERROR,
          ownerKey: placeKey,
          outcomeKey: requestKey,
          pendingKey: null,
        });
      }
    };

    const delay = !changedPlace && !isLive ? OVERHEAD_SCRUB_DEBOUNCE_MS : 0;
    const debounce = delay === 0 ? null : setTimeout(() => void request(), delay);
    if (delay === 0) void request();

    return () => {
      sequenceRef.current += 1;
      if (debounce !== null) clearTimeout(debounce);
      controller.abort();
      if (abortRef.current === controller) abortRef.current = null;
    };
  }, [asOfIso, documentVisible, isIntersecting, isLive, latitude, longitude, placeKey, retryToken]);

  const requestedKey = placeKey !== null && asOfIso !== null ? `${placeKey}\u0000${asOfIso}` : null;
  const view = deriveOverheadView(
    state,
    placeKey,
    requestedKey,
    isIntersecting && documentVisible,
  );
  return { ...view, requestedAsOf: view.isUpdating ? asOfIso : null };
}
