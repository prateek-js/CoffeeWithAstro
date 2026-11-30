import { Children, cloneElement, isValidElement, useId, type JSX, type ReactNode } from "react";

export interface FormFieldProps {
  /** The visible label text. */
  label: string;
  /** The `id` of the wrapped control — wired into the label's `htmlFor`. */
  htmlFor: string;
  /** Optional muted help text under the control. */
  hint?: string;
  /** Optional error text under the control (shown alongside the hint). */
  error?: string;
  /** Marks the label as required (an `aria-required` marker + `*`). */
  required?: boolean;
  children: ReactNode;
}

/**
 * The admin form field wrapper (Task 4 of the admin portal UI cleanup):
 * ties a visible label to its control via `htmlFor` and exposes hint/error
 * text to assistive technology by cloning the child control with
 * `aria-describedby` pointing at the hint/error element ids — so a plain
 * `<input id="pack-id">` becomes fully described without the caller
 * threading ids by hand.
 *
 * Wraps the existing `components/ui/Input` (or any control) at the
 * converted pages; it does not restyle the control itself.
 */
export function FormField({ label, htmlFor, hint, error, required = false, children }: FormFieldProps): JSX.Element {
  const hintId = useId();
  const errorId = useId();
  const describedBy = [error ? errorId : null, hint ? hintId : null]
    .filter(Boolean)
    .join(" ");

  const child = Children.only(children);
  const describedChild =
    describedBy && isValidElement<{ "aria-describedby"?: string }>(child)
      ? cloneElement(child, { "aria-describedby": describedBy })
      : child;

  return (
    <div className="flex flex-col gap-1">
      <label
        htmlFor={htmlFor}
        aria-required={required || undefined}
        className="text-sm font-medium"
      >
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      {describedChild}
      {hint ? (
        <p id={hintId} className="text-xs text-foreground/70">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
