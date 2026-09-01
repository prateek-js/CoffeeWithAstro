import type { HTMLAttributes, ReactNode } from "react";

/**
 * Small pill label (plan.md Task 26). Replaces the previous per-component
 * `rounded-full bg-blue-100 ... dark:bg-blue-900/40 ...` / `bg-green-100
 * ... dark:bg-green-900/40 ...` one-off className strings (see
 * `RuleCard`'s "Admin" pill and `lib/sentiment.ts`'s sentiment pill) with a
 * fixed set of token-backed variants, so a pill's color always tracks
 * Task 25's active theme rather than a hardcoded light/dark Tailwind pair.
 */
export type BadgeVariant = "neutral" | "primary" | "accent" | "success" | "warning" | "danger";

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: "border border-border bg-surface-muted text-foreground/80",
  primary: "border border-primary/30 bg-primary/15 text-primary",
  accent: "border border-accent/30 bg-accent/15 text-accent",
  success: "border border-success/30 bg-success/15 text-success",
  warning: "border border-warning/30 bg-warning/15 text-warning",
  danger: "border border-danger/30 bg-danger/15 text-danger",
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  children?: ReactNode;
}

export function Badge({ variant = "neutral", className = "", children, ...rest }: BadgeProps) {
  return (
    <span
      className={`lofi-target inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${VARIANT_CLASSES[variant]} ${className}`.trim()}
      {...rest}
    >
      {children}
    </span>
  );
}
