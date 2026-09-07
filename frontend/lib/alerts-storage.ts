"use client";

import {
  emptyTransitSnapshot,
  mergeAlerts,
  type TransitEvent,
  type TransitSnapshot,
} from "@/lib/transit-events";

/**
 * localStorage persistence for cosmic alerts (docs/tasks.md TASK-001d).
 *
 * Keys follow the project convention (`coffeewithastro:` prefix, same as
 * `lib/theme-provider.tsx`'s `coffeewithastro:theme`). Two records live
 * side by side:
 *
 *   - `coffeewithastro:alerts:events`  — the inbox: every event ever seen,
 *     oldest first, deduped by id via mergeAlerts.
 *   - `coffeewithastro:alerts:read`    — JSON array of event ids the user
 *     has read.
 *   - `coffeewithastro:alerts:snapshot` — the last transit observation
 *     (TransitSnapshot) the detectors diff against.
 *   - `coffeewithastro:alerts:toasted`  — event ids already surfaced as a
 *     toast; guards against a reload re-toasting the same event.
 *
 * localStorage can throw (privacy modes, quota, disabled storage) — every
 * accessor degrades to in-memory defaults rather than crashing the app.
 */

const ALERTS_KEY = "coffeewithastro:alerts:events";
const READ_KEY = "coffeewithastro:alerts:read";
const SNAPSHOT_KEY = "coffeewithastro:alerts:snapshot";
const TOASTED_KEY = "coffeewithastro:alerts:toasted";

export interface AlertsState {
  events: TransitEvent[];
  readIds: Set<string>;
  snapshot: TransitSnapshot | null;
  toastedIds: Set<string>;
}

export function emptyAlertsState(): AlertsState {
  return { events: [], readIds: new Set(), snapshot: null, toastedIds: new Set() };
}

function safeGetItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Non-fatal: the in-memory state still holds this session's alerts.
  }
}

function isEvent(value: unknown): value is TransitEvent {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    (candidate.kind === "ingress" || candidate.kind === "retrograde") &&
    typeof candidate.planet === "string" &&
    typeof candidate.detail === "string" &&
    typeof candidate.observedOn === "string"
  );
}

/** Reads the persisted state. Corrupt or absent records degrade to empty. */
export function loadAlertsState(): AlertsState {
  const state = emptyAlertsState();

  try {
    const rawEvents = safeGetItem(ALERTS_KEY);
    if (rawEvents) {
      const parsed: unknown = JSON.parse(rawEvents);
      if (Array.isArray(parsed)) {
        state.events = parsed.filter(isEvent);
      }
    }
  } catch {
    state.events = [];
  }

  try {
    const rawRead = safeGetItem(READ_KEY);
    if (rawRead) {
      const parsed: unknown = JSON.parse(rawRead);
      if (Array.isArray(parsed)) {
        state.readIds = new Set(parsed.filter((id): id is string => typeof id === "string"));
      }
    }
  } catch {
    state.readIds = new Set();
  }

  try {
    const rawSnapshot = safeGetItem(SNAPSHOT_KEY);
    if (rawSnapshot) {
      const parsed: unknown = JSON.parse(rawSnapshot);
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        typeof (parsed as TransitSnapshot).observedOn === "string" &&
        typeof (parsed as TransitSnapshot).signIndices === "object" &&
        typeof (parsed as TransitSnapshot).retrograde === "object"
      ) {
        state.snapshot = parsed as TransitSnapshot;
      }
    }
  } catch {
    state.snapshot = null;
  }

  try {
    const rawToasted = safeGetItem(TOASTED_KEY);
    if (rawToasted) {
      const parsed: unknown = JSON.parse(rawToasted);
      if (Array.isArray(parsed)) {
        state.toastedIds = new Set(parsed.filter((id): id is string => typeof id === "string"));
      }
    }
  } catch {
    state.toastedIds = new Set();
  }

  return state;
}

export function persistEvents(events: TransitEvent[]): void {
  safeSetItem(ALERTS_KEY, JSON.stringify(events));
}

export function persistReadIds(readIds: Set<string>): void {
  safeSetItem(READ_KEY, JSON.stringify([...readIds]));
}

export function persistSnapshot(snapshot: TransitSnapshot): void {
  safeSetItem(SNAPSHOT_KEY, JSON.stringify(snapshot));
}

export function persistToastedIds(toastedIds: Set<string>): void {
  safeSetItem(TOASTED_KEY, JSON.stringify([...toastedIds]));
}

export function clearAllAlertStorage(): void {
  for (const key of [ALERTS_KEY, READ_KEY, SNAPSHOT_KEY, TOASTED_KEY]) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore — removal failure leaves stale data but nothing breaks.
    }
  }
}

/**
 * Append new events to the in-memory event list (deduped by id via
 * mergeAlerts) and persist. Returns the merged list for the caller to store.
 */
export function appendEvents(existing: TransitEvent[], incoming: TransitEvent[]): TransitEvent[] {
  if (incoming.length === 0) return existing;
  const merged = mergeAlerts(existing, incoming);
  persistEvents(merged);
  return merged;
}

export { emptyTransitSnapshot };
