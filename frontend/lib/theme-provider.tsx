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

import { DEFAULT_THEME_NAME, isThemeName, type ThemeName } from "@/lib/design-tokens";

/**
 * Theme context/provider (plan.md Task 25).
 *
 * Persistence model:
 *   - Authenticated users: the source of truth is `User.themePreference`
 *     (Prisma). `app/layout.tsx` (a server component) reads it via
 *     `auth()` + `prisma.user.findUnique` BEFORE first paint and passes it
 *     in as `initialTheme`, AND renders `<html data-theme={...}>` itself —
 *     so the correct theme's CSS variables (`app/globals.css`'s
 *     `[data-theme="..."]` blocks) are already active in the very first
 *     byte of HTML the browser paints. This provider never needs to (and
 *     must not) overwrite that attribute on initial render for the
 *     authenticated case — see the `useState` initializer below, which
 *     only consults `localStorage` when `initialTheme` is `null` (i.e.
 *     the visitor is unauthenticated, or an authenticated user with no
 *     stored preference yet).
 *   - Unauthenticated visitors: there is no server-known preference
 *     (`initialTheme` is `null`), so this provider falls back to
 *     `localStorage` alone, per plan.md's acceptance criterion. A one-time
 *     flash is acceptable here (unavoidable without a preference cookie,
 *     which is out of this task's scope) — only the authenticated path is
 *     required to be flash-free.
 *
 * `setTheme` always mirrors the choice into `localStorage` (harmless, and
 * doubles as an offline-friendly cache for authenticated users too) but
 * deliberately does NOT call the preferences API itself — `ThemeSwitcher`
 * owns that decision, since only it knows (via `useSession`) whether the
 * current visitor is authenticated and should have their choice persisted
 * server-side at all.
 */

const THEME_STORAGE_KEY = "coffeewithastro:theme";

interface ThemeContextValue {
  theme: ThemeName;
  setTheme: (theme: ThemeName) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredTheme(): ThemeName | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeName(stored) ? stored : null;
  } catch {
    // localStorage can throw in privacy modes / disabled-storage browsers —
    // degrade to the default theme rather than crash the app.
    return null;
  }
}

function writeStoredTheme(theme: ThemeName): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // See readStoredTheme — best-effort only.
  }
}

interface ThemeProviderProps {
  children: ReactNode;
  /**
   * Server-resolved theme for the current session, or `null` when there is
   * none known server-side (unauthenticated visitor, or an authenticated
   * user with `themePreference` still unset). Passed down from
   * `app/layout.tsx`.
   */
  initialTheme: ThemeName | null;
}

export function ThemeProvider({ children, initialTheme }: ThemeProviderProps) {
  // Unauthenticated (or preference-less) fallback: consult localStorage
  // synchronously during the initial render, via the lazy `useState`
  // initializer, rather than in a mount effect — this avoids a redundant
  // write-back of the just-read value to localStorage on the very first
  // commit (the write effect below would otherwise still close over the
  // pre-update `theme`). Skipped entirely when the server already
  // resolved a theme, so this never clobbers the flash-free authenticated
  // path.
  const [theme, setThemeState] = useState<ThemeName>(
    () => initialTheme ?? readStoredTheme() ?? DEFAULT_THEME_NAME,
  );

  // Keep the DOM attribute Tailwind's `[data-theme="..."]` selectors key
  // off in sync with state, and persist every change to localStorage.
  // `app/layout.tsx` already sets the correct initial value server-side;
  // this effect only takes over for *subsequent* changes (theme switches),
  // so it never introduces the flash it exists to avoid downstream.
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    writeStoredTheme(theme);
  }, [theme]);

  const setTheme = useCallback((next: ThemeName) => {
    setThemeState(next);
  }, []);

  const value = useMemo<ThemeContextValue>(() => ({ theme, setTheme }), [theme, setTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
