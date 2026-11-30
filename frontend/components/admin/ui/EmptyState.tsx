import type { HTMLAttributes, JSX, ReactNode } from "react";

export interface EmptyStateProps extends HTMLAttributes<HTMLDivElement> {
  /** The "No ... yet." headline. */
  title: string;
  /** Optional guidance line under the title. */
  description?: string;
  /** Optional call to action, typically a primary `Button` ("Add New"). */
  action?: ReactNode;
}

/**
 * The empty-state block (Task 4 of the admin portal UI cleanup): replaces
 * the per-page plain "No ... yet." `<p>` with a centred, token-styled
 * panel that can carry guidance and the add action.
 *
 * `data-testid` (and any other DOM prop) reaches the root element via
 * `HTMLAttributes`.
 */
export function EmptyState({ title, description, action, className = "", ...rest }: EmptyStateProps): JSX.Element {
  return (
    <div
      className={`flex flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-surface-muted/50 px-6 py-10 text-center ${className}`.trim()}
      {...rest}
    >
      <p className="text-sm font-medium text-foreground">{title}</p>
      {description ? (
        <p className="max-w-sm text-sm text-foreground/70">{description}</p>
      ) : null}
      {action ? <div className="mt-2 flex items-center gap-2">{action}</div> : null}
    </div>
  );
}
