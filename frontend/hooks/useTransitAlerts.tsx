"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { NotificationCenter } from "@/components/notifications/NotificationCenter";
import { useToast } from "@/components/ui/ToastProvider";
import {
  appendEvents,
  clearAllAlertStorage,
  emptyAlertsState,
  loadAlertsState,
  persistReadIds,
  persistSnapshot,
  persistToastedIds,
  type AlertsState,
} from "@/lib/alerts-storage";
import { decryptChartPayload } from "@/lib/chart-crypto";
import { detectTransitEvents, todayIsoDate } from "@/lib/transit-events";
import type { RawChartData } from "@/types/chart";

/**
 * Cosmic-alerts engine (docs/tasks.md TASK-001e).
 *
 * Runs on dashboard pages only: fetches today's transit positions for the
 * primary kundli (first item of GET /api/kundli — creation-ordered desc) via
 * the chart proxy, diffs against the persisted TransitSnapshot with
 * detectTransitEvents, then:
 *
 *   1. appends new events to the persisted inbox,
 *   2. fires a toast per event not yet toasted this browser (dedupe by
 *      event id — a reload never re-toasts),
 *   3. persists the new snapshot for the next visit.
 *
 * Guards:
 *   - session must be authenticated (checked by caller mounting this only
 *     on authed pages; the fetch 401s harmlessly otherwise),
 *   - one transit pass per session (ref CloseRef) — no polling loop,
 *   - transient chart failure keeps the previous snapshot (handled inside
 *     detectTransitEvents) so the next successful check can't flood.
 */

const TOAST_DURATION_MS = 6000;

interface PrimaryKundli {
  id: string;
}

function toKundliPayload(raw: unknown): PrimaryKundli | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const first = raw[0] as Record<string, unknown>;
  return typeof first.id === "string" ? { id: first.id } : null;
}

function isChartPayload(value: unknown): value is Pick<RawChartData, "transit_planets"> {
  return (
    typeof value === "object" &&
    value !== null &&
    "transit_planets" in value
  );
}

export function useTransitAlerts(): {
  events: AlertsState["events"];
  readIds: AlertsState["readIds"];
  markRead: (id: string) => void;
  markAllRead: () => void;
  clearAll: () => void;
} {
  const { showToast } = useToast();
  const [state, setState] = useState<AlertsState>(() => emptyAlertsState());
  const [hydrated, setHydrated] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const hasRunRef = useRef(false);

  // Hydrate from localStorage once on mount (client only). `hydrated` is
  // state, not a ref, so the transit check below is guaranteed to run only
  // in the render where `state` already holds the persisted events/snapshot
  // — reading a ref here would race the check against an empty baseline
  // (snapshot=null → first-observation semantics → swallowed events).
  useEffect(() => {
    setState(loadAlertsState());
    setHydrated(true);
  }, []);

  const runTransitCheck = useCallback(async () => {
    if (hasRunRef.current) return;
    hasRunRef.current = true;

    try {
      const kundliResponse = await fetch("/api/kundli");
      if (!kundliResponse.ok) return;
      const kundli = toKundliPayload(await kundliResponse.json());
      if (!kundli) return;

      const chartResponse = await fetch(
        `/api/chart/${kundli.id}?house_system=P&transit_date=${todayIsoDate()}`,
      );
      if (!chartResponse.ok) return;
      const chartBuf = await chartResponse.arrayBuffer();
      const chartPayload: unknown = await decryptChartPayload(chartBuf, kundli.id);
      if (!isChartPayload(chartPayload)) return;

      const current = stateRef.current;
      const { events: newEvents, snapshot } = detectTransitEvents(
        chartPayload,
        current.snapshot,
        todayIsoDate(),
      );
      if (!snapshot) return;

      let nextState: AlertsState = {
        ...current,
        snapshot,
      };

      if (newEvents.length > 0) {
        const mergedEvents = appendEvents(current.events, newEvents);
        const freshlyToasted = newEvents.filter(
          (event) => !current.toastedIds.has(event.id),
        );
        const toastedIds = new Set(current.toastedIds);
        for (const event of freshlyToasted) toastedIds.add(event.id);

        nextState = {
          ...nextState,
          events: mergedEvents,
          toastedIds,
        };

        for (const event of freshlyToasted) {
          showToast({
            title: "Cosmic alert",
            message: event.detail,
            variant: event.severity,
            duration: TOAST_DURATION_MS,
          });
        }
        persistToastedIds(toastedIds);
      }

      persistSnapshot(snapshot);
      setState(nextState);
    } catch {
      // Silent: alerts are ambient. Next session retries naturally.
    }
  }, [showToast]);

  useEffect(() => {
    if (!hydrated) return;
    runTransitCheck();
  }, [hydrated, runTransitCheck]);

  const markRead = useCallback((id: string) => {
    setState((current) => {
      const readIds = new Set(current.readIds);
      readIds.add(id);
      persistReadIds(readIds);
      return { ...current, readIds };
    });
  }, []);

  const markAllRead = useCallback(() => {
    setState((current) => {
      const readIds = new Set([...current.readIds, ...current.events.map((e) => e.id)]);
      persistReadIds(readIds);
      return { ...current, readIds };
    });
  }, []);

  const clearAll = useCallback(() => {
    clearAllAlertStorage();
    setState(emptyAlertsState());
  }, []);

  return {
    events: state.events,
    readIds: state.readIds,
    markRead,
    markAllRead,
    clearAll,
  };
}

/**
 * The composed dashboard-header widget: owns the transit check AND renders
 * the NotificationCenter bell, so dashboard pages mount exactly one thing.
 */
export function CosmicAlertsBell() {
  const { events, readIds, markRead, markAllRead, clearAll } = useTransitAlerts();
  return (
    <NotificationCenter
      events={events}
      readIds={readIds}
      onMarkRead={markRead}
      onMarkAllRead={markAllRead}
      onClear={clearAll}
    />
  );
}
