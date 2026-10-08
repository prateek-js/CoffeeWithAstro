"use client";

import { useEffect, useState } from "react";

import { decryptChartPayload } from "@/lib/chart-crypto";
import {
  parseTransitSnapshot,
  type RawTransitSnapshot,
  type TransitSnapshot,
} from "@/lib/transit-snapshot";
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
 * Fetches the backend's Swiss Ephemeris snapshot for a simulated instant.
 *
 * The client engine drives every animation frame; this hook only supplies an
 * accurate value to snap to once the clock stops moving. Requests are
 * debounced, stale ones are aborted, finished ones are cached by
 * (timestamp, house system) so stepping back and forth is free, and any
 * failure leaves `snapshot` null so callers keep the client values.
 */
export function useTransitSnapshot({
  kundliId,
  timestamp,
  houseSystem = "P",
  enabled,
  debounceMs = 350,
}: UseTransitSnapshotOptions): UseTransitSnapshotResult {
  const key = `${houseSystem}:${timestamp}`;
  const [cache, setCache] = useState<ReadonlyMap<string, TransitSnapshot>>(() => new Map());
  const [failedKey, setFailedKey] = useState<string | null>(null);

  const cached = cache.get(key) ?? null;

  useEffect(() => {
    if (!enabled || cached) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/transit-snapshot/${kundliId}?timestamp=${timestamp}&house_system=${houseSystem}`,
          { signal: controller.signal },
        );
        if (!response.ok) {
          setFailedKey(key);
          return;
        }
        const buf = await response.arrayBuffer();
        const raw = await decryptChartPayload<RawTransitSnapshot>(buf, kundliId);
        const parsed = parseTransitSnapshot(raw);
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
  }, [enabled, cached, kundliId, timestamp, houseSystem, key, debounceMs]);

  if (cached) return { snapshot: cached, status: "ready" };
  if (!enabled) return { snapshot: null, status: "idle" };
  if (failedKey === key) return { snapshot: null, status: "error" };
  return { snapshot: null, status: "loading" };
}
