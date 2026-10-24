"use client";

import { useCallback, useSyncExternalStore } from "react";

export type AstrologySystem = "parashari" | "jaimini";

export const ASTROLOGY_SYSTEM_STORAGE_KEY = "cwa:astrology-system";

const listeners = new Set<() => void>();
// Used when localStorage is unavailable, so the switch still works for the session.
let memoryChoice: AstrologySystem = "parashari";

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function getSnapshot(): AstrologySystem {
  try {
    const stored = window.localStorage.getItem(ASTROLOGY_SYSTEM_STORAGE_KEY);
    if (stored === "jaimini" || stored === "parashari") return stored;
  } catch {
    // fall through to the in-memory choice
  }
  return memoryChoice;
}

/** The selected astrology system, remembered per browser. Server render and first paint are Parashari. */
export function useAstrologySystem(): [AstrologySystem, (system: AstrologySystem) => void] {
  const system = useSyncExternalStore<AstrologySystem>(subscribe, getSnapshot, () => "parashari");

  const setSystem = useCallback((next: AstrologySystem) => {
    memoryChoice = next;
    try {
      window.localStorage.setItem(ASTROLOGY_SYSTEM_STORAGE_KEY, next);
    } catch {
      // Storage unavailable: the choice lasts for this session only.
    }
    listeners.forEach((listener) => listener());
  }, []);

  return [system, setSystem];
}
