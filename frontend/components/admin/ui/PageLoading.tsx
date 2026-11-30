import type { JSX } from "react";

export interface PageLoadingProps {
  /**
   * The visually-hidden label announced to screen readers (default
   * "Loading..."). Never rendered as visible text — the skeleton blocks
   * are the visual.
   */
  label?: string;
}

const SKELETON_BLOCKS = [
  "w-full",
  "w-5/6",
  "w-4/6",
  "w-full",
  "w-3/6",
];

/**
 * The loading skeleton (Task 4 of the admin portal UI cleanup): replaces
 * the per-page plain "Loading..." text with pulse-animated placeholder
 * blocks (`bg-surface-muted`, token-backed) inside a polite, busy status
 * region whose label is visually hidden (`sr-only`) for screen readers.
 */
export function PageLoading({ label = "Loading..." }: PageLoadingProps): JSX.Element {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex flex-col gap-3"
      data-testid="admin-page-loading"
    >
      <span className="sr-only">{label}</span>
      {SKELETON_BLOCKS.map((width, index) => (
        <div
          key={index}
          className={`h-3 animate-pulse rounded-md bg-surface-muted ${width}`}
        />
      ))}
    </div>
  );
}
