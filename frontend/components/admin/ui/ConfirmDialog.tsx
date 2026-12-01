import { useEffect, useRef, useState, type JSX } from "react";

import { Button } from "@/components/ui/Button";

export interface ConfirmDialogProps {
  /** Whether the dialog is open; renders nothing when false. */
  open: boolean;
  title: string;
  description?: string;
  confirmLabel: string;
  /** `danger` (default) renders the destructive confirm button. */
  tone?: "danger" | "primary";
  /**
   * An async action is in flight: the confirm button shows `aria-busy`
   * and the component's confirm latch (plus the caller's own state) keeps
   * `onConfirm` to at most one call per open.
   */
  busy?: boolean;
  onConfirm(): void;
  onCancel(): void;
}

function focusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      // Form controls are part of the Tab cycle: without them the trap's
      // wrap-around would skip any input/select/textarea in the dialog
      // (a11y review follow-up).
      "a[href], button:not([disabled]), [tabindex]:not([tabindex=\"-1\"]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])",
    ),
  );
}

/**
 * The destructive-action confirmation dialog (Task 4 of the admin portal
 * UI cleanup, ruling R6): built and tested here, but used by NO page yet —
 * no admin page calls `window.confirm` today, so Tasks 6-9 deliberately
 * keep current behaviour and may adopt this only when their tests are
 * updated in the same commit.
 *
 * Behaviour: modal (`role="dialog"` + `aria-modal`), focus moves into the
 * dialog on open and returns to the previously focused element on close,
 * Escape cancels, Tab/Shift+Tab cycle inside (the same simple trap as
 * `AdminShell`'s drawer), the confirm button fires `onConfirm` at most
 * once while `busy`, and the cancel button stays enabled.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  tone = "danger",
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps): JSX.Element | null {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const onCancelRef = useRef(onCancel);
  const [confirmedThisOpen, setConfirmedThisOpen] = useState(false);

  // Latches the first confirm per open so a double click (or any re-click
  // before the caller flips `busy`/`open` off) fires `onConfirm` at most
  // once. The latch resets whenever the dialog is closed.
  useEffect(() => {
    if (!open) {
      setConfirmedThisOpen(false);
    }
  }, [open]);

  // Focus management keyed ONLY on `open`: callers typically pass inline
  // `onConfirm`/`onCancel` closures that change identity every page
  // render, and re-running focus capture on each would mis-capture
  // "previously focused". Escape/Tab handlers read the latest `onCancel`
  // through the ref instead.
  onCancelRef.current = onCancel;

  useEffect(() => {
    if (!open) {
      return;
    }
    previouslyFocusedRef.current = document.activeElement as HTMLElement | null;

    const dialog = dialogRef.current;
    if (dialog === null) {
      return;
    }
    dialog.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (dialogRef.current === null) {
        return;
      }
      if (event.key === "Escape") {
        onCancelRef.current();
        return;
      }
      if (event.key !== "Tab") {
        return;
      }
      const focusables = focusableElements(dialogRef.current);
      if (focusables.length === 0) {
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !dialogRef.current?.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !dialogRef.current?.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocusedRef.current?.focus();
    };
  }, [open]);

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-background/80"
        aria-hidden="true"
        onClick={onCancel}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="relative w-full max-w-sm rounded-xl border border-border bg-surface p-4 shadow-lg"
      >
        <h2 className="font-serif text-lg font-semibold">{title}</h2>
        {description ? (
          <p className="mt-2 text-sm text-foreground/70">{description}</p>
        ) : null}
        <div className="mt-4 flex justify-end gap-3">
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            type="button"
            variant={tone === "danger" ? "danger" : "primary"}
            aria-busy={busy || undefined}
            onClick={() => {
              // The latch (not `disabled`) enforces the at-most-once
              // contract while busy: the first click lands, repeats before
              // the dialog closes are swallowed.
              if (!confirmedThisOpen) {
                setConfirmedThisOpen(true);
                onConfirm();
              }
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
