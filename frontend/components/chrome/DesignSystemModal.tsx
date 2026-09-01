"use client";

import type { CSSProperties } from "react";

import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { SectionHeading } from "@/components/ui/SectionHeading";
import {
  THEME_NAMES,
  THEMES,
  type Theme,
  type ThemeColors,
} from "@/lib/design-tokens";

/**
 * Design System reference view (plan.md Task 36).
 *
 * Renders every value in `lib/design-tokens.ts`'s `THEMES` record LIVE —
 * color swatches, font-family samples, radii, and elevation (box-shadow)
 * samples — for all 4 themes at once, side by side, so a change to
 * `design-tokens.ts` shows up here with no edit to this file. Per that
 * file's own docstring, the palette values are intentional placeholders
 * pending Figma mockups; this view exists to prove the plumbing works
 * end-to-end, not to propose a finished visual language.
 *
 * Color swatches use inline `style` (rather than a Tailwind class) because
 * the literal color value being displayed IS the content, not decoration —
 * the same rationale already used for `GunaBreakdown.tsx`'s data-driven
 * `style={{ width: ... }}` bars. Radii/elevation samples follow the same
 * reasoning: a `border-radius`/`box-shadow` value read from `THEMES` has no
 * general-purpose Tailwind utility class that can represent an arbitrary
 * runtime string.
 *
 * Exported both as `DesignSystemReference` (the raw content, used by
 * `app/design-system/page.tsx`) and `DesignSystemModal` (the same content
 * wrapped in the app's standard modal chrome — see `TokenPurchaseModal` —
 * for the "opened from dashboard nav" half of the acceptance criterion).
 */

const COLOR_ROLES: Array<{ key: keyof ThemeColors; label: string }> = [
  { key: "background", label: "Background" },
  { key: "foreground", label: "Foreground" },
  { key: "surface", label: "Surface" },
  { key: "surfaceMuted", label: "Surface Muted" },
  { key: "border", label: "Border" },
  { key: "primary", label: "Primary" },
  { key: "primaryForeground", label: "Primary Foreground" },
  { key: "accent", label: "Accent" },
  { key: "success", label: "Success" },
  { key: "warning", label: "Warning" },
  { key: "danger", label: "Danger" },
];

function ColorSwatch({ label, value }: { label: string; value: string }) {
  const swatchStyle: CSSProperties = { backgroundColor: value };
  return (
    <div className="flex items-center gap-3">
      <span
        className="h-8 w-8 flex-shrink-0 rounded-md border border-border"
        style={swatchStyle}
        aria-hidden="true"
      />
      <div className="flex flex-col">
        <span className="text-sm font-medium">{label}</span>
        <span className="font-mono text-xs text-foreground/60">{value}</span>
      </div>
    </div>
  );
}

function ThemeCard({ theme }: { theme: Theme }) {
  return (
    <Card className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold">{theme.label}</h3>
        <Badge variant={theme.colorScheme === "dark" ? "primary" : "neutral"}>
          {theme.colorScheme}
        </Badge>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-foreground/60">
          Colors
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {COLOR_ROLES.map(({ key, label }) => (
            <ColorSwatch key={key} label={label} value={theme.colors[key]} />
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-foreground/60">
          Typography
        </p>
        <p style={{ fontFamily: theme.typography.fontSans }} className="text-sm">
          Sans: The quick brown fox jumps over the lazy dog.
        </p>
        <p style={{ fontFamily: theme.typography.fontSerif }} className="text-sm">
          Serif: The quick brown fox jumps over the lazy dog.
        </p>
        <p style={{ fontFamily: theme.typography.fontMono }} className="text-sm">
          Mono: The quick brown fox jumps over the lazy dog.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-foreground/60">
          Radii
        </p>
        <div className="flex flex-wrap items-end gap-3">
          {Object.entries(theme.radii).map(([key, value]) => (
            <div key={key} className="flex flex-col items-center gap-1">
              <span
                className="h-12 w-12 border border-border bg-surface-muted"
                style={{ borderRadius: value }}
                aria-hidden="true"
              />
              <span className="text-xs text-foreground/60">
                {key}: {value}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-foreground/60">
          Elevation
        </p>
        <div className="flex flex-wrap items-end gap-4">
          {Object.entries(theme.elevation).map(([key, value]) => (
            <div key={key} className="flex flex-col items-center gap-1">
              <span
                className="h-12 w-12 rounded-md bg-surface"
                style={{ boxShadow: value }}
                aria-hidden="true"
              />
              <span className="max-w-[8rem] text-center text-xs text-foreground/60">
                {key}
              </span>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

export function DesignSystemReference() {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeading
        title="Design System"
        subtitle="Live values from lib/design-tokens.ts — every theme, at once. Colors are placeholders pending final Figma mockups."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        {THEME_NAMES.map((name) => (
          <ThemeCard key={name} theme={THEMES[name]} />
        ))}
      </div>
    </div>
  );
}

export interface DesignSystemModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function DesignSystemModal({ isOpen, onClose }: DesignSystemModalProps) {
  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="design-system-modal-title"
        className="max-h-[85vh] w-full max-w-4xl overflow-y-auto rounded-lg border border-border bg-background p-6 text-foreground shadow-lg"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="design-system-modal-title" className="sr-only">
            Design System
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="ml-auto text-sm text-foreground/60"
          >
            Close
          </button>
        </div>
        <DesignSystemReference />
      </div>
    </div>
  );
}
