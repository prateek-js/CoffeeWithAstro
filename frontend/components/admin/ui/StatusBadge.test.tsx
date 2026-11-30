/**
 * @jest-environment jsdom
 */
/**
 * Tests for `StatusBadge` (Task 4 of the admin portal UI cleanup — R7: a
 * read-only status display mapping each admin status to a `Badge` variant).
 *
 * Variant mapping (documented in the component's JSDoc, chosen from
 * `components/ui/Badge.tsx`'s variant list: neutral | primary | accent |
 * success | warning | danger):
 *   active   → success  (the most positive variant)
 *   inactive → neutral  (dim/neutral)
 *   premium  → accent   (the highlighted/gold variant)
 *   free     → neutral
 *   hidden   → warning
 *   disabled → danger   (off/disabled is the strongest negative here)
 *   pending  → warning  (waiting state)
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import type { BadgeVariant } from "@/components/ui/Badge";

import { StatusBadge, STATUS_BADGE_VARIANTS } from "./StatusBadge";

const STATUS_DEFAULT_LABELS: Record<string, string> = {
  active: "Active",
  inactive: "Inactive",
  premium: "Premium",
  free: "Free",
  hidden: "Hidden",
  disabled: "Disabled",
  pending: "Pending",
};

const STATUS_VARIANTS: Record<string, BadgeVariant> = {
  active: "success",
  inactive: "neutral",
  premium: "accent",
  free: "neutral",
  hidden: "warning",
  disabled: "danger",
  pending: "warning",
};

/** Each Badge variant's distinctive token class (from Badge.tsx). */
const VARIANT_TOKEN_CLASSES: Record<BadgeVariant, string> = {
  neutral: "bg-surface-muted",
  primary: "bg-primary/15",
  accent: "bg-accent/15",
  success: "bg-success/15",
  warning: "bg-warning/15",
  danger: "bg-danger/15",
};

describe("StatusBadge", () => {
  it.each(Object.keys(STATUS_DEFAULT_LABELS))(
    'renders the default label "%s" on a Badge with the mapped variant',
    (status) => {
      render(<StatusBadge status={status as never} />);

      const badge = screen.getByText(STATUS_DEFAULT_LABELS[status]);
      expect(badge).toBeInTheDocument();
      // A Badge pill carrying the mapped variant's token classes via the
      // underlying Badge.
      expect(badge).toHaveClass("rounded-full");
      expect(badge).toHaveClass(VARIANT_TOKEN_CLASSES[STATUS_VARIANTS[status]]);
      expect(badge.tagName).toBe("SPAN");
    },
  );

  it("exposes the status→variant mapping for the JSDoc contract", () => {
    expect(STATUS_BADGE_VARIANTS).toEqual(STATUS_VARIANTS);
  });

  it("overrides the label via the label prop", () => {
    render(<StatusBadge status="active" label="Enabled" />);

    expect(screen.getByText("Enabled")).toBeInTheDocument();
    expect(screen.queryByText("Active")).not.toBeInTheDocument();
  });
});
