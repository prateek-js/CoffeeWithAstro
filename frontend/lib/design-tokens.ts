/**
 * Design system token config (plan.md Task 25, Chunk G).
 *
 * This file is the SINGLE SOURCE OF TRUTH for every color/typography/radii/
 * elevation value used by the 4-theme switcher ("cosmic-dark",
 * "roasted-mocha", "paper-blueprint", "starlight-light"). Per the task's
 * product context, the actual palette has NOT been finalized yet — the
 * values below are intentionally plain, sane placeholders (a genuinely dark
 * theme, a genuinely light theme, etc.) chosen only to prove the plumbing
 * works end-to-end. Swapping in the final "cosmic coffee-shop" palette later
 * is meant to be a pure edit of the `THEMES` object below — no other file
 * in this task (`theme-provider.tsx`, `ThemeSwitcher.tsx`, the API route)
 * should ever need to change to accommodate new color values.
 *
 * `app/globals.css` mirrors each theme's `colors` values as CSS custom
 * properties inside `[data-theme="..."]` selector blocks — see that file's
 * top-of-file comment for why the values must ALSO exist as literal CSS
 * (not just here): avoiding flash-of-wrong-theme on initial load requires
 * the browser to apply the right variables from the raw HTML+CSS alone,
 * before any client JS runs, which Tailwind v4's CSS-first config can't do
 * by importing a `.ts` file directly. When editing a color here, mirror the
 * same edit in `globals.css`'s matching `[data-theme="..."]` block.
 */

export type ThemeName =
  | "cosmic-dark"
  | "latte-light";

/**
 * Core color roles every theme must define. Deliberately generic
 * ("surface", "accent", "danger") rather than literal hues, so the same
 * role names stay meaningful across all 4 themes regardless of their final
 * palette.
 */
export interface ThemeColors {
  background: string;
  foreground: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  primary: string;
  primaryForeground: string;
  accent: string;
  success: string;
  warning: string;
  danger: string;
}

export interface ThemeTypography {
  fontSans: string;
  fontSerif: string;
  fontMono: string;
}

export interface ThemeRadii {
  sm: string;
  md: string;
  lg: string;
  xl: string;
}

export interface ThemeElevation {
  sm: string;
  md: string;
  lg: string;
}

export interface Theme {
  name: ThemeName;
  /** Human-readable label shown in `ThemeSwitcher`. */
  label: string;
  /** Hints the browser's native UI (scrollbars, form controls) to match. */
  colorScheme: "light" | "dark";
  colors: ThemeColors;
  typography: ThemeTypography;
  radii: ThemeRadii;
  elevation: ThemeElevation;
}

const SHARED_TYPOGRAPHY: ThemeTypography = {
  fontSans: "var(--font-geist-sans), system-ui, sans-serif",
  fontSerif: "var(--font-lora), Georgia, 'Times New Roman', serif",
  fontMono: "var(--font-geist-mono), 'Courier New', monospace",
};

const SHARED_RADII: ThemeRadii = {
  sm: "0.25rem",
  md: "0.5rem",
  lg: "1rem",
  xl: "1.5rem",
};

const SHARED_ELEVATION: ThemeElevation = {
  sm: "0 1px 2px 0 rgb(0 0 0 / 0.08)",
  md: "0 4px 12px 0 rgb(0 0 0 / 0.16)",
  lg: "0 12px 32px 0 rgb(0 0 0 / 0.28)",
};

export const THEMES: Record<ThemeName, Theme> = {
  "cosmic-dark": {
    name: "cosmic-dark",
    label: "Cosmic Dark",
    colorScheme: "dark",
    colors: {
      background: "#150d09",
      foreground: "#f8f2ec",
      surface: "#231710",
      surfaceMuted: "#2f1f16",
      border: "#422b1f",
      primary: "#e58e26",
      primaryForeground: "#100905",
      accent: "#f59e0b",
      success: "#84cc16",
      warning: "#facc15",
      danger: "#f87171",
    },
    typography: SHARED_TYPOGRAPHY,
    radii: SHARED_RADII,
    elevation: SHARED_ELEVATION,
  },
  "latte-light": {
    name: "latte-light",
    label: "Latte Light",
    colorScheme: "light",
    colors: {
      background: "#faf6f0",
      foreground: "#2b1b12",
      surface: "#ffffff",
      surfaceMuted: "#f3ebe1",
      border: "#dfd2c4",
      primary: "#b85d19",
      primaryForeground: "#ffffff",
      accent: "#d97706",
      success: "#2e8b57",
      warning: "#b45309",
      danger: "#c0392b",
    },
    typography: SHARED_TYPOGRAPHY,
    radii: SHARED_RADII,
    elevation: SHARED_ELEVATION,
  },
};

export const THEME_NAMES = Object.keys(THEMES) as ThemeName[];

/**
 * Fallback theme used whenever no preference is known yet.
 */
export const DEFAULT_THEME_NAME: ThemeName = "cosmic-dark";

/** Narrows an arbitrary string (e.g. from `localStorage` or a DB column) to a known `ThemeName`. */
export function isThemeName(value: unknown): value is ThemeName {
  return typeof value === "string" && THEME_NAMES.includes(value as ThemeName);
}
