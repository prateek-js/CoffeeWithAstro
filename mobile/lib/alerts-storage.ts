import * as SecureStore from "expo-secure-store";

import {
  emptyTransitSnapshot,
  mergeAlerts,
  type TransitEvent,
  type TransitSnapshot,
} from "@/lib/transit-events";

/**
 * Persistence for cosmic alerts, the SecureStore counterpart of
 * `frontend/lib/alerts-storage.ts` (keep the two in sync). Records:
 *
 *   - `...alerts_events`   - the inbox: every event ever seen, oldest first,
 *     deduped by id via mergeAlerts.
 *   - `...alerts_read`     - JSON array of event ids the user has read.
 *   - `...alerts_snapshot` - the last transit observation the detectors diff
 *     against.
 *
 * Web also persists "already toasted" ids; mobile has no toasts, so that
 * record is not ported. SecureStore keys may only contain alphanumerics,
 * ".", "-" and "_", hence underscores instead of web's colons. Every accessor
 * degrades to empty defaults rather than throwing.
 */

const ALERTS_KEY = "coffeewithastro_alerts_events";
const READ_KEY = "coffeewithastro_alerts_read";
const SNAPSHOT_KEY = "coffeewithastro_alerts_snapshot";

export interface AlertsState {
  events: TransitEvent[];
  readIds: Set<string>;
  snapshot: TransitSnapshot | null;
}

export function emptyAlertsState(): AlertsState {
  return { events: [], readIds: new Set(), snapshot: null };
}

async function safeGetItem(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function safeSetItem(key: string, value: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(key, value);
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

function parseJson(raw: string | null): unknown {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/** Reads the persisted state. Corrupt or absent records degrade to empty. */
export async function loadAlertsState(): Promise<AlertsState> {
  const state = emptyAlertsState();

  const events = parseJson(await safeGetItem(ALERTS_KEY));
  if (Array.isArray(events)) state.events = events.filter(isEvent);

  const read = parseJson(await safeGetItem(READ_KEY));
  if (Array.isArray(read)) {
    state.readIds = new Set(read.filter((id): id is string => typeof id === "string"));
  }

  const snapshot = parseJson(await safeGetItem(SNAPSHOT_KEY));
  if (
    typeof snapshot === "object" &&
    snapshot !== null &&
    typeof (snapshot as TransitSnapshot).observedOn === "string" &&
    typeof (snapshot as TransitSnapshot).signIndices === "object" &&
    typeof (snapshot as TransitSnapshot).retrograde === "object"
  ) {
    state.snapshot = snapshot as TransitSnapshot;
  }

  return state;
}

export async function persistEvents(events: TransitEvent[]): Promise<void> {
  await safeSetItem(ALERTS_KEY, JSON.stringify(events));
}

export async function persistReadIds(readIds: Set<string>): Promise<void> {
  await safeSetItem(READ_KEY, JSON.stringify([...readIds]));
}

export async function persistSnapshot(snapshot: TransitSnapshot): Promise<void> {
  await safeSetItem(SNAPSHOT_KEY, JSON.stringify(snapshot));
}

/** Clears the inbox and read state. The snapshot is kept so clearing does not re-baseline. */
export async function clearAlertInbox(): Promise<void> {
  for (const key of [ALERTS_KEY, READ_KEY]) {
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {
      // Ignore - removal failure leaves stale data but nothing breaks.
    }
  }
}

/**
 * Merge new events into the list (deduped by id via mergeAlerts) and persist.
 * Returns the merged list for the caller to store.
 */
export async function appendEvents(
  existing: TransitEvent[],
  incoming: TransitEvent[],
): Promise<TransitEvent[]> {
  if (incoming.length === 0) return existing;
  const merged = mergeAlerts(existing, incoming);
  await persistEvents(merged);
  return merged;
}

export { emptyTransitSnapshot };
