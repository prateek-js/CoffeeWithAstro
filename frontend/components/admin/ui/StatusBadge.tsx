import type { JSX } from "react";

import { Badge, type BadgeVariant } from "@/components/ui/Badge";

export type AdminStatus =
  | "active"
  | "inactive"
  | "premium"
  | "free"
  | "hidden"
  | "disabled"
  | "pending";

export const STATUS_BADGE_VARIANTS: Record<AdminStatus, BadgeVariant> = {
  active: "success",
  inactive: "neutral",
  premium: "accent",
  free: "neutral",
  hidden: "warning",
  disabled: "danger",
  pending: "warning",
};

const STATUS_BADGE_LABELS: Record<AdminStatus, string> = {
  active: "Active",
  inactive: "Inactive",
  premium: "Premium",
  free: "Free",
  hidden: "Hidden",
  disabled: "Disabled",
  pending: "Pending",
};

export interface StatusBadgeProps {
  status: AdminStatus;
  /** Overrides the default label for the status. */
  label?: string;
}

/**
 * Read-only status display (Task 4 of the admin portal UI cleanup, ruling
 * R7): maps an admin status onto a `components/ui/Badge` variant — it does
 * not restyle Badge, only chooses the variant and label.
 *
 * Variant mapping (`components/ui/Badge.tsx` variants: neutral | primary |
 * accent | success | warning | danger):
 *   - `active`   → success  — the most positive variant
 *   - `inactive` → neutral  — dim/neutral
 *   - `premium`  → accent   — the highlighted (gold) variant
 *   - `free`     → neutral  — the unremarkable tier
 *   - `hidden`   → warning  — not visible but not broken
 *   - `disabled` → danger   — switched off (strongest negative available)
 *   - `pending`  → warning  — waiting on something
 *
 * Default labels: Active / Inactive / Premium / Free / Hidden / Disabled /
 * Pending; override with the `label` prop.
 */
export function StatusBadge({ status, label }: StatusBadgeProps): JSX.Element {
  return (
    <Badge variant={STATUS_BADGE_VARIANTS[status]}>
      {label ?? STATUS_BADGE_LABELS[status]}
    </Badge>
  );
}
