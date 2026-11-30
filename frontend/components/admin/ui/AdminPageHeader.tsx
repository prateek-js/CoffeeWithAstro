import Link from "next/link";
import type { JSX, ReactNode } from "react";

export interface AdminBreadcrumb {
  label: string;
  href?: string;
}

export interface AdminPageHeaderProps {
  /** The page's `<h1>`. */
  title: string;
  /** Optional muted line under the title. */
  description?: string;
  /** Optional trailing slot, typically a primary `Button` ("Add New"). */
  action?: ReactNode;
  /**
   * Optional breadcrumb trail for subpages: rendered as a
   * `nav[aria-label="Breadcrumb"]`; entries with an `href` become links,
   * the last entry renders as plain text.
   */
  breadcrumbs?: AdminBreadcrumb[];
}

/**
 * The admin page's title block (Task 4 of the admin portal UI cleanup):
 * the page's `<h1>` with an optional description, a trailing action slot
 * and optional breadcrumbs. Replaces the per-page
 * `<div className="flex ...">` + raw `<h1>` blocks the cleanup converts.
 *
 * Presentation only — colors come from the theme tokens.
 */
export function AdminPageHeader({ title, description, action, breadcrumbs }: AdminPageHeaderProps): JSX.Element {
  return (
    <div className="flex flex-col gap-1">
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label="Breadcrumb" className="text-xs text-foreground/60">
          <ol className="flex flex-wrap items-center gap-1">
            {breadcrumbs.map((crumb, index) => {
              const isLast = index === breadcrumbs.length - 1;
              return (
                <li key={`${crumb.label}-${index}`} className="flex items-center gap-1">
                  {crumb.href && !isLast ? (
                    <Link
                      href={crumb.href}
                      className="underline underline-offset-4 hover:text-foreground"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span aria-current={isLast ? "page" : undefined}>{crumb.label}</span>
                  )}
                  {!isLast && <span aria-hidden="true">/</span>}
                </li>
              );
            })}
          </ol>
        </nav>
      ) : null}

      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-serif text-2xl font-semibold">{title}</h1>
          {description ? <p className="text-sm text-foreground/70">{description}</p> : null}
        </div>
        {action ? <div className="flex items-center gap-2">{action}</div> : null}
      </div>
    </div>
  );
}
