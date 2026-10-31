"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

import {
  FAMILY_STORAGE_KEY,
  defaultFamilySelection,
  parseFamilySelection,
  toggleFamilyMember,
} from "@/lib/family-charts";

const listeners = new Set<() => void>();
// Used only once localStorage has failed, so selection still works for the session.
let memoryRaw: string | null = null;
let storageFailed = false;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function getSnapshot(): string | null {
  if (storageFailed) return memoryRaw;
  try {
    return window.localStorage.getItem(FAMILY_STORAGE_KEY);
  } catch {
    return memoryRaw;
  }
}

function save(selection: string[]) {
  const raw = JSON.stringify(selection);
  memoryRaw = raw;
  try {
    window.localStorage.setItem(FAMILY_STORAGE_KEY, raw);
  } catch {
    // Storage unavailable: the selection lasts for this session only.
    storageFailed = true;
  }
  listeners.forEach((listener) => listener());
}

/**
 * The family members being compared, remembered per browser. Server render
 * and first paint use the default (active chart first); a stored choice
 * applies right after hydration.
 */
export function useFamilySelection(
  validIds: readonly string[],
  activeId: string | null,
): { selection: string[]; toggle: (id: string) => void } {
  const raw = useSyncExternalStore(subscribe, getSnapshot, () => null);
  const idsKey = validIds.join("|");

  const selection = useMemo(() => {
    const ids = idsKey === "" ? [] : idsKey.split("|");
    return parseFamilySelection(raw, ids) ?? defaultFamilySelection(ids, activeId);
  }, [raw, idsKey, activeId]);

  const toggle = useCallback(
    (id: string) => save(toggleFamilyMember(selection, id)),
    [selection],
  );

  return { selection, toggle };
}
