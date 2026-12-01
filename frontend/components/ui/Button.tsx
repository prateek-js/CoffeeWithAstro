import type { ButtonHTMLAttributes } from "react";

/**
 * Shared button primitive (plan.md Task 26).
 *
 * Six variants cover every button/button-styled-link shape that existed
 * across the restyled surfaces before this task (see grep of the previous
 * `rounded ... bg-foreground`, `border ... <hardcoded palette text>
 * underline`, etc. one-off className strings this replaces):
 *   - `primary`   — solid call-to-action (form submits, "New kundli").
 *   - `secondary` — solid but muted (rule-builder node "+AND/+OR/+Condition").
 *   - `outline`   — bordered, transparent background (inactive chart tab).
 *   - `ghost`     — no border/background, underlined text (inline "Edit").
 *   - `danger`    — solid destructive action.
 *   - `dangerGhost` — underlined destructive text action (inline "Delete").
 *
 * Every variant's colors come from Task 25's theme tokens (`bg-primary`,
 * `text-danger`, `border-border`, ...) so switching themes re-colors every
 * button instantly without this component changing.
 */
export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "dangerGhost";
export type ButtonSize = "sm" | "md";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "border border-primary bg-primary text-primary-foreground hover:opacity-90",
  secondary: "border border-border bg-surface-muted text-foreground hover:border-primary/60",
  outline: "border border-border bg-transparent text-foreground hover:border-primary/60",
  ghost: "border border-transparent bg-transparent text-foreground underline underline-offset-4 hover:opacity-80",
  danger: "border border-danger bg-danger text-primary-foreground hover:opacity-90",
  dangerGhost:
    "border border-transparent bg-transparent text-danger underline underline-offset-4 hover:opacity-80",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "px-2.5 py-1 text-xs",
  md: "px-4 py-2 text-sm",
};

export interface ButtonVariantOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

/**
 * Exposes the same class-string computation `Button` uses internally, for
 * the handful of call sites that need identical styling on a real anchor
 * (`next/link`'s `<Link>`) rather than a `<button>` element — e.g. `RuleCard`'s
 * "Edit" link, which must stay a navigable link for keyboard/right-click/
 * middle-click semantics, not a button with an `onClick` navigation.
 */
export function buttonVariants({ variant = "primary", size = "md", className = "" }: ButtonVariantOptions = {}): string {
  const isBare = variant === "ghost" || variant === "dangerGhost";
  const shape = isBare ? "font-medium" : "rounded-md font-medium";
  const hover = isBare ? "" : " hover:-translate-y-0.5 hover:shadow-md";
  return `inline-flex items-center justify-center ${shape} ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} transition-all${hover} disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:shadow-none ${className}`.trim();
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /**
   * Marks the button as awaiting an async action: disables it and sets
   * `aria-busy`. Deliberately does NOT override `children` with a generic
   * "Loading…" label — callers (e.g. `KundliForm`, `RuleCard`) already
   * compute their own in-flight label ("Saving...", "Deleting..."), and
   * this is a pure presentation pass, not a behavior change.
   */
  isLoading?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  isLoading = false,
  disabled,
  className = "",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      className={`lofi-target ${buttonVariants({ variant, size, className })}`}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...rest}
    >
      {children}
    </button>
  );
}
