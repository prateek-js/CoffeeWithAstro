import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState } from "react-native";

import { useActiveKundli } from "@/lib/active-kundli";
import {
  appendEvents,
  clearAlertInbox,
  emptyAlertsState,
  loadAlertsState,
  persistReadIds,
  persistSnapshot,
  type AlertsState,
} from "@/lib/alerts-storage";
import { fetchTransitChart } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { detectTransitEvents, todayIsoDate } from "@/lib/transit-events";

/**
 * Cosmic-alerts engine, the mobile counterpart of web's `useTransitAlerts`
 * (`frontend/hooks/useTransitAlerts.tsx`). Once per local day (on launch and
 * whenever the app returns to the foreground on a new day) it fetches today's
 * transit positions through the active kundli's chart, diffs them against the
 * persisted snapshot with `detectTransitEvents`, appends new events to the
 * persisted inbox, and stores the new snapshot. Transit positions do not
 * depend on the natal chart, so any kundli gives the same result.
 *
 * Differences from web: no toasts (there is no toast layer on mobile), and
 * "Clear" keeps the snapshot so the next check does not silently re-baseline.
 * A failed check is retried on the next foreground, not the next session.
 */

export interface TransitAlertsContextValue {
  events: AlertsState["events"];
  readIds: AlertsState["readIds"];
  unreadCount: number;
  markRead: (id: string) => void;
  markAllRead: () => void;
  clearAll: () => void;
}

const TransitAlertsContext = createContext<TransitAlertsContextValue | null>(null);

export function TransitAlertsProvider({ children }: PropsWithChildren) {
  const { token } = useAuth();
  const { activeKundli } = useActiveKundli();
  const kundliId = activeKundli?.id ?? null;

  const [state, setState] = useState<AlertsState>(() => emptyAlertsState());
  const [hydrated, setHydrated] = useState(false);
  const stateRef = useRef(state);
  // Declared before the effects that read it, so it is current when they run.
  useEffect(() => {
    stateRef.current = state;
  });
  const checkedOnRef = useRef<string | null>(null);
  const inFlightRef = useRef(false);

  // Hydrate before the first check, so the check diffs against the persisted
  // snapshot rather than an empty baseline (which would swallow events).
  useEffect(() => {
    let cancelled = false;
    loadAlertsState().then((loaded) => {
      if (cancelled) return;
      setState(loaded);
      setHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const runCheck = useCallback(async () => {
    if (!token || !kundliId || inFlightRef.current) return;
    const today = todayIsoDate();
    if (checkedOnRef.current === today) return;
    inFlightRef.current = true;
    try {
      const chart = await fetchTransitChart(token, kundliId, today, "P");
      const current = stateRef.current;
      const { events: newEvents, snapshot } = detectTransitEvents(chart, current.snapshot, today);
      if (!snapshot) return;

      const events = newEvents.length > 0 ? await appendEvents(current.events, newEvents) : current.events;
      await persistSnapshot(snapshot);
      checkedOnRef.current = today;
      setState((latest) => ({ ...latest, events, snapshot }));
    } catch {
      // Silent: alerts are ambient. The next foreground retries.
    } finally {
      inFlightRef.current = false;
    }
  }, [token, kundliId]);

  useEffect(() => {
    if (!hydrated) return;
    runCheck();
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") runCheck();
    });
    return () => sub.remove();
  }, [hydrated, runCheck]);

  const markRead = useCallback((id: string) => {
    const readIds = new Set(stateRef.current.readIds);
    readIds.add(id);
    setState((current) => ({ ...current, readIds }));
    persistReadIds(readIds);
  }, []);

  const markAllRead = useCallback(() => {
    const readIds = new Set([...stateRef.current.readIds, ...stateRef.current.events.map((e) => e.id)]);
    setState((current) => ({ ...current, readIds }));
    persistReadIds(readIds);
  }, []);

  const clearAll = useCallback(() => {
    setState((current) => ({ ...emptyAlertsState(), snapshot: current.snapshot }));
    clearAlertInbox();
  }, []);

  const value = useMemo<TransitAlertsContextValue>(
    () => ({
      events: state.events,
      readIds: state.readIds,
      unreadCount: state.events.filter((e) => !state.readIds.has(e.id)).length,
      markRead,
      markAllRead,
      clearAll,
    }),
    [state.events, state.readIds, markRead, markAllRead, clearAll],
  );

  return <TransitAlertsContext.Provider value={value}>{children}</TransitAlertsContext.Provider>;
}

export function useTransitAlerts(): TransitAlertsContextValue {
  const ctx = useContext(TransitAlertsContext);
  if (!ctx) throw new Error("useTransitAlerts must be used inside <TransitAlertsProvider>");
  return ctx;
}
