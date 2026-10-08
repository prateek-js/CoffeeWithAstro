import { useEffect, useState } from "react";

import { fetchTransitSnapshot } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { TransitSnapshot } from "@/lib/transit-snapshot";
import type { HouseSystem } from "@/types/chart";

export type TransitSnapshotStatus = "idle" | "loading" | "ready" | "error";

interface UseTransitSnapshotOptions {
  kundliId: string;
  /** Unix seconds, minute-aligned (see `snapshotTimestamp`). */
  timestamp: number;
  houseSystem?: HouseSystem;
  /** False while the simulation is playing: no request is made and the last one is abandoned. */
  enabled: boolean;
  debounceMs?: number;
}

interface UseTransitSnapshotResult {
  /** The snapshot for exactly `timestamp`, or null when unavailable (pending, failed or disabled). */
  snapshot: TransitSnapshot | null;
  status: TransitSnapshotStatus;
}

const MAX_CACHED_SNAPSHOTS = 64;

/**
 * Mobile counterpart of `frontend/hooks/useTransitSnapshot.ts`: fetches the
 * backend's Swiss Ephemeris snapshot once the simulation clock stops moving.
 * Requests are debounced, stale ones aborted, finished ones cached by
 * (timestamp, house system), and any failure leaves `snapshot` null so the
 * caller keeps the client-engine values.
 */
export function useTransitSnapshot({
  kundliId,
  timestamp,
  houseSystem = "P",
  enabled,
  debounceMs = 350,
}: UseTransitSnapshotOptions): UseTransitSnapshotResult {
  const { token } = useAuth();
  const key = `${houseSystem}:${timestamp}`;
  const [cache, setCache] = useState<ReadonlyMap<string, TransitSnapshot>>(() => new Map());
  const [failedKey, setFailedKey] = useState<string | null>(null);

  const cached = cache.get(key) ?? null;

  useEffect(() => {
    if (!enabled || cached || !token) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const parsed = await fetchTransitSnapshot(
          token,
          kundliId,
          timestamp,
          houseSystem,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setCache((prev) => {
          const next = new Map(prev);
          next.set(key, parsed);
          while (next.size > MAX_CACHED_SNAPSHOTS) {
            const oldest = next.keys().next().value;
            if (oldest === undefined) break;
            next.delete(oldest);
          }
          return next;
        });
        setFailedKey((current) => (current === key ? null : current));
      } catch {
        if (!controller.signal.aborted) setFailedKey(key);
      }
    }, debounceMs);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [enabled, cached, token, kundliId, timestamp, houseSystem, key, debounceMs]);

  if (cached) return { snapshot: cached, status: "ready" };
  if (!enabled) return { snapshot: null, status: "idle" };
  if (failedKey === key) return { snapshot: null, status: "error" };
  return { snapshot: null, status: "loading" };
}
