import type { HTMLAttributes, JSX, ReactNode } from "react";

export type NoticeTone = "info" | "success" | "warning" | "danger";

const TONE_CLASSES: Record<NoticeTone, string> = {
  info: "border-primary/30 bg-primary/10 text-foreground",
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/40 bg-warning/10 text-foreground",
  danger: "border-danger/40 bg-danger/10 text-danger",
};

const TONE_ROLES: Record<NoticeTone, "alert" | "status"> = {
  info: "status",
  success: "status",
  warning: "alert",
  danger: "alert",
};

export interface NoticeProps extends HTMLAttributes<HTMLParagraphElement> {
  tone: NoticeTone;
  children: ReactNode;
}

/**
 * An inline, tone-styled message (Task 4 of the admin portal UI cleanup) —
 * the replacement for the per-page hardcoded-red error `<p>`s and one-off
 * info lines. Accessibility follows the tone: `warning`/`danger` are
 * assertive (`role="alert"`), `info`/`success` polite (`role="status"`).
 *
 * `data-testid` (and any other DOM prop) reaches the root element via
 * `HTMLAttributes`.
 */
export function Notice({ tone, children, className = "", ...rest }: NoticeProps): JSX.Element {
  return (
    <p
      role={TONE_ROLES[tone]}
      className={`rounded-md border px-3 py-2 text-sm ${TONE_CLASSES[tone]} ${className}`.trim()}
      {...rest}
    >
      {children}
    </p>
  );
}
