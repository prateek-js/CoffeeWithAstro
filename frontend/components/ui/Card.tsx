import type { HTMLAttributes, ReactNode } from "react";

/**
 * Shared surface container (plan.md Task 26). Restyles every card-shaped
 * chrome in the kundli/chart/rules surfaces to consume Task 25's theme
 * tokens (`--surface`/`--border`, mapped to Tailwind's `bg-surface`/
 * `border-border` utilities by `app/globals.css`'s `@theme inline` block)
 * instead of the hardcoded `border-black/10 dark:border-white/15` pairs
 * those components previously hand-rolled. Because the color comes from a
 * CSS variable resolved at paint time, every `Card` re-themes instantly
 * when `ThemeSwitcher` flips `data-theme` — no per-component change needed.
 *
 * Deliberately just a styled `<div>` (no polymorphic `as` prop): every
 * current call site either renders `Card` directly or nests it inside a
 * `next/link` `<Link>` (e.g. `KundliCard`), and a plain div nests validly
 * inside an anchor. Kept intentionally plain per the task's guidance to
 * favor a small, reusable primitive over a bespoke, over-configured one —
 * the real visual language arrives later against Figma mockups.
 */
export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /**
   * Adds a hover affordance (border/shadow transition) for cards that act
   * as a click target themselves, e.g. `KundliCard`'s whole-card link.
   */
  hoverable?: boolean;
  children?: ReactNode;
}

export function Card({ hoverable = false, className = "", children, ...rest }: CardProps) {
  const base = "rounded-lg border border-border bg-surface p-4 shadow-sm";
  const hover = hoverable ? " transition-colors hover:border-primary/60 hover:shadow-md" : "";

  return (
    // `lofi-target` opts this primitive into the lo-fi dashed treatment
    // (app/globals.css's [data-fidelity="lo-fi"] block, plan.md Task 37).
    <div className={`lofi-target ${base}${hover} ${className}`.trim()} {...rest}>
      {children}
    </div>
  );
}
