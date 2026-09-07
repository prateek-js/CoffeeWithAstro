import type { RawChartPlanet, RawChartData } from "@/types/chart";

/**
 * Transit-event detection (docs/tasks.md TASK-001).
 *
 * Pure functions: no fetch, no DOM, no theme. Everything here is
 * deterministic on its inputs and exhaustively unit-tested
 * (lib/transit-events.test.ts).
 *
 * Detection model — change-driven, not absolute:
 *
 * The task spec's literal "transit sign differs from natal sign" would fire
 * for ~11 of 13 bodies every single day (a transit planet is almost never
 * in its natal sign), flooding the inbox with non-events. Instead, events
 * fire when a body's *transit* state CHANGES relative to the previous
 * observation, which is what an ingress/retrograde station actually is:
 *
 *   - `ingress` — a body's transit sign differs from its previous transit
 *     sign (its current sign != last-seen sign).
 *   - `retrograde` — a body's retrograde flag differs from last-seen
 *     (station: direct→retrograde or retrograde→direct).
 *
 * "Previous observation" comes from a caller-managed snapshot (persisted in
 * localStorage by the notification center). The first-ever observation
 * establishes the baseline and emits nothing — alerts begin from the second
 * check onward.
 *
 * Synthetic/spammy bodies are excluded up front:
 *   - `Ascendant` is not a body (derived from houses(), moves a full sign
 *     every ~2 hours — would fire constantly).
 *   - `Rahu`/`Ketu` are always retrograde (lunar nodes) and always exactly
 *     opposite each other — their retrograde state never changes.
 */

export type TransitEventKind = "ingress" | "retrograde";

export type TransitEventSeverity = "info" | "success" | "warning" | "danger";

export interface TransitEvent {
  /** Stable identity: `${kind}:${planet}` — used for dedupe/read-tracking. */
  id: string;
  kind: TransitEventKind;
  planet: string;
  /** Human-readable one-liner, e.g. "Mars enters Leo". */
  detail: string;
  severity: TransitEventSeverity;
  /** ISO date (YYYY-MM-DD) of the transit observation that produced this event. */
  observedOn: string;
}

/**
 * Bodies whose transit state is not meaningful for alerting — see the
 * module docstring. Ascendant is synthetic; Rahu/Ketu are permanently
 * retrograde by definition, so their stationing never changes.
 */
const EXCLUDED_PLANETS = new Set(["Ascendant", "Rahu", "Ketu"]);

export interface TransitSnapshot {
  /** ISO date of the most recent transit observation. */
  observedOn: string;
  /** planet name -> its last-seen transit sign index. */
  signIndices: Record<string, number>;
  /** planet name -> its last-seen retrograde state. */
  retrograde: Record<string, boolean>;
}

export function emptyTransitSnapshot(observedOn: string): TransitSnapshot {
  return { observedOn, signIndices: {}, retrograde: {} };
}

/** today's date as YYYY-MM-DD in local time — matches the n8n runbook convention. */
export function todayIsoDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function isDetectable(planet: RawChartPlanet): boolean {
  return !EXCLUDED_PLANETS.has(planet.name);
}

/**
 * Detect transit events by diffing `chart.transit_planets` against
 * `previous`. On the very first observation (no snapshot) returns `[]` and
 * just reports the new snapshot — see the module doc for why.
 *
 * Returns `{ events, snapshot }` — callers must persist `snapshot` for the
 * next run. `snapshot` is `null` when the chart has no transit data at all
 * (e.g. the transit call failed upstream); in that case the previous
 * snapshot is passed through unchanged so a transient failure doesn't
 * cause a flood of spurious "changes" on the next successful check.
 */
export function detectTransitEvents(
  chart: Pick<RawChartData, "transit_planets">,
  previous: TransitSnapshot | null,
  observedOn: string = todayIsoDate(),
): { events: TransitEvent[]; snapshot: TransitSnapshot | null } {
  const transits = chart.transit_planets;
  if (!transits || transits.length === 0) {
    return { events: [], snapshot: previous };
  }

  const snapshot: TransitSnapshot = { observedOn, signIndices: {}, retrograde: {} };
  for (const planet of transits) {
    if (!isDetectable(planet)) continue;
    snapshot.signIndices[planet.name] = planet.sign_index;
    snapshot.retrograde[planet.name] = planet.retrograde;
  }

  if (!previous) {
    return { events: [], snapshot };
  }

  const events: TransitEvent[] = [];
  for (const planet of transits) {
    if (!isDetectable(planet)) continue;

    const previousSign = previous.signIndices[planet.name];
    if (previousSign !== undefined && previousSign !== planet.sign_index) {
      events.push({
        id: `ingress:${planet.name}`,
        kind: "ingress",
        planet: planet.name,
        detail: `${planet.name} enters ${planet.sign_name}`,
        severity: "info",
        observedOn,
      });
    }

    const previousRetrograde = previous.retrograde[planet.name];
    if (previousRetrograde !== undefined && previousRetrograde !== planet.retrograde) {
      events.push({
        id: `retrograde:${planet.name}`,
        kind: "retrograde",
        planet: planet.name,
        detail: planet.retrograde
          ? `${planet.name} stations retrograde`
          : `${planet.name} stations direct`,
        severity: planet.retrograde ? "warning" : "success",
        observedOn,
      });
    }
  }

  return { events, snapshot };
}

/**
 * Merge freshly detected events into a persisted alert list, deduping by
 * event `id`: an event already stored (read or unread) is never duplicated,
 * and re-observation of the same event refreshes nothing — the earliest
 * sighting wins.
 */
export function mergeAlerts(
  existing: TransitEvent[],
  incoming: TransitEvent[],
): TransitEvent[] {
  const seen = new Set(existing.map((event) => event.id));
  const merged = [...existing];
  for (const event of incoming) {
    if (seen.has(event.id)) continue;
    seen.add(event.id);
    merged.push(event);
  }
  return merged;
}
