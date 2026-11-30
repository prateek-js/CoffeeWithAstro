import type { HTMLAttributes, JSX, ReactNode } from "react";

import { Card } from "@/components/ui/Card";

export interface AdminSectionProps extends HTMLAttributes<HTMLDivElement> {
  /** Optional section title (an `h2` — the page's `h1` belongs to `AdminPageHeader`). */
  title?: string;
  /** Optional muted line under the title. */
  description?: string;
  /** Optional trailing slot (e.g. a "Add New" `Button`). */
  actions?: ReactNode;
  children: ReactNode;
}

/**
 * A titled card section (Task 4 of the admin portal UI cleanup) — the
 * admin kit's generic surface for a group of related content. Reuses
 * `components/ui/Card` (token-backed surface) rather than restyling it;
 * the admin kit only adds the heading/description/actions chrome.
 *
 * `data-testid` (and any other DOM prop) reaches the root element via
 * `HTMLAttributes`.
 */
export function AdminSection({ title, description, actions, children, ...rest }: AdminSectionProps): JSX.Element {
  return (
    <Card {...rest}>
      {title || actions ? (
        <div className="mb-3 flex items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            {title ? <h2 className="font-serif text-lg font-semibold">{title}</h2> : null}
            {description ? <p className="text-sm text-foreground/70">{description}</p> : null}
          </div>
          {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </Card>
  );
}
