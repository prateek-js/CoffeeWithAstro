"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

/**
 * Fidelity-mode context/provider (plan.md Task 37).
 *
 * Studio-chrome feature: lets a designer/admin preview the whole UI at
 * three render fidelities —
 *   - "hi-fi"   : the real production rendering (the default, and the only
 *                 mode end users ever see, since the only toggle is
 *                 admin-gated).
 *   - "mid-fi"  : the real rendering with a subtle "in review" cue, to
 *                 make it obvious in screenshots/walkthroughs that a
 *                 surface is being evaluated rather than shipped.
 *   - "lo-fi"   : the reference prototype's dashed-border "wireframe"
 *                 treatment — every annotated surface gets a dashed
 *                 outline plus its spec label, so the underlying
 *                 information architecture reads through the polish.
 *
 * Mechanism mirrors Task 25's ThemeProvider exactly: state here, mirrored
 * into a `data-fidelity` attribute on `<html>`, so the treatment is pure
 * CSS (`app/globals.css`'s `[data-fidelity="..."]` blocks) keyed off the
 * attribute — no per-component re-render or prop-drilling is needed, and
 * any component that carries the `lofi-target` class / `data-spec-id`
 * attribute is automatically covered. The choice persists to
 * `localStorage` (admin-only UX tool; there is deliberately no server-side
 * preference column for it — unlike the user-facing theme, fidelity is a
 * design-QA lens, not a user preference).
 */

export type Fidelity = "lo-fi" | "mid-fi" | "hi-fi";

export const FIDELITY_LEVELS: readonly Fidelity[] = ["lo-fi", "mid-fi", "hi-fi"] as const;

export const FIDELITY_LABELS: Record<Fidelity, string> = {
  "lo-fi": "Lo-Fi",
  "mid-fi": "Mid-Fi",
  "hi-fi": "Hi-Fi",
};

const DEFAULT_FIDELITY: Fidelity = "hi-fi";

const FIDELITY_STORAGE_KEY = "coffeewithastro:fidelity";

interface FidelityContextValue {
  fidelity: Fidelity;
  setFidelity: (fidelity: Fidelity) => void;
}

const FidelityContext = createContext<FidelityContextValue | null>(null);

function isFidelity(value: unknown): value is Fidelity {
  return typeof value === "string" && (FIDELITY_LEVELS as readonly string[]).includes(value);
}

function readStoredFidelity(): Fidelity {
  if (typeof window === "undefined") return DEFAULT_FIDELITY;
  try {
    const stored = window.localStorage.getItem(FIDELITY_STORAGE_KEY);
    return isFidelity(stored) ? stored : DEFAULT_FIDELITY;
  } catch {
    // localStorage can throw in privacy modes / disabled-storage browsers —
    // degrade to the default fidelity rather than crash the app.
    return DEFAULT_FIDELITY;
  }
}

function writeStoredFidelity(fidelity: Fidelity): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FIDELITY_STORAGE_KEY, fidelity);
  } catch {
    // Best-effort only — see readStoredFidelity.
  }
}

export function FidelityProvider({ children }: { children: ReactNode }) {
  const [fidelity, setFidelityState] = useState<Fidelity>(readStoredFidelity);

  // Keep the DOM attribute `app/globals.css`'s `[data-fidelity="..."]`
  // selectors key off in sync with state, and persist every change.
  useEffect(() => {
    document.documentElement.setAttribute("data-fidelity", fidelity);
    writeStoredFidelity(fidelity);
  }, [fidelity]);

  const setFidelity = useCallback((next: Fidelity) => {
    setFidelityState(next);
  }, []);

  const value = useMemo<FidelityContextValue>(
    () => ({ fidelity, setFidelity }),
    [fidelity, setFidelity],
  );

  return <FidelityContext.Provider value={value}>{children}</FidelityContext.Provider>;
}

export function useFidelity(): FidelityContextValue {
  const context = useContext(FidelityContext);
  if (!context) {
    throw new Error("useFidelity must be used within a FidelityProvider");
  }
  return context;
}
