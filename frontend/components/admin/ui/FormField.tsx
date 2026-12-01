import {
  Children,
  cloneElement,
  isValidElement,
  useId,
  type JSX,
  type ReactNode,
} from "react";

/**
 * The props `FormField` may add to the cloned child control. Merge-only:
 * values the child already carries are appended/kept, never replaced.
 */
type ChildProps = {
  "aria-describedby"?: string;
  "aria-required"?: boolean;
};

export interface FormFieldProps {
  /** The visible label text. */
  label: string;
  /** The `id` of the wrapped control — wired into the label's `htmlFor`. */
  htmlFor: string;
  /** Optional muted help text under the control. */
  hint?: string;
  /** Optional error text under the control (shown alongside the hint). */
  error?: string;
  /**
   * Marks the field as required: `aria-required` lands on the cloned
   * control (a label is not a form control, so assistive tech reads the
   * requirement from there); the label keeps only the visible `*` marker.
   */
  required?: boolean;
  children: ReactNode;
}

/**
 * The admin form field wrapper (Task 4 of the admin portal UI cleanup):
 * ties a visible label to its control via `htmlFor` and exposes hint/error
 * text to assistive technology by cloning the child control with
 * `aria-describedby` pointing at the hint/error element ids — so a plain
 * `<input id="pack-id">` becomes fully described without the caller
 * threading ids by hand. `required` marks the cloned control with
 * `aria-required` (the label keeps only the visible `*` marker) and any
 * `aria-describedby` the child already carries is merged, not overwritten
 * (a11y review follow-ups).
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
  // Clone whenever there is something to add: the hint/error `aria-describedby`
  // pointer, or the `aria-required` marker.
  const describedChild =
    (describedBy || required) && isValidElement<ChildProps>(child)
      ? cloneElement(child, {
          // Merge, not overwrite: a child that already carries an
          // `aria-describedby` (e.g. its own error slot) keeps it and the
          // hint/error ids are appended space-separated.
          "aria-describedby": child.props["aria-describedby"]
            ? `${child.props["aria-describedby"]} ${describedBy}`
            : describedBy,
          // `aria-required` belongs on the control itself (the label keeps
          // only the visible `*` marker) — the a11y review follow-up.
          "aria-required": required || undefined,
        })
      : child;

  return (
    <div className="flex flex-col gap-1">
      <label
        htmlFor={htmlFor}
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
