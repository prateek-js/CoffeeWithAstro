/**
 * @jest-environment jsdom
 */
/**
 * Tests for `ConfirmDialog` (Task 4 of the admin portal UI cleanup — R6:
 * built and tested but deliberately used by NO page yet, since no page
 * calls `window.confirm` today).
 *
 * Behaviour pinned here: closed when `open` is false; a modal dialog that
 * moves focus into itself on open and returns it to the previously focused
 * element on close; Escape cancels; Tab cycles inside (simple trap, same
 * approach as `AdminShell`'s drawer); the confirm button fires `onConfirm`
 * at most once while `busy`; the cancel button stays enabled.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";

import { ConfirmDialog } from "./ConfirmDialog";

function openDialog(overrides: Partial<Parameters<typeof ConfirmDialog>[0]> = {}) {
  const onConfirm = jest.fn();
  const onCancel = jest.fn();
  render(
    <div>
      <button type="button" data-testid="opener">
        Trigger
      </button>
      <ConfirmDialog
        open
        title="Delete pack?"
        description="This removes the pack for every customer immediately."
        confirmLabel="Delete"
        onConfirm={onConfirm}
        onCancel={onCancel}
        {...overrides}
      />
    </div>,
  );
  return { onConfirm, onCancel };
}

describe("ConfirmDialog", () => {
  it("renders nothing when open is false", () => {
    render(
      <ConfirmDialog
        open={false}
        title="Delete pack?"
        confirmLabel="Delete"
        onConfirm={() => {}}
        onCancel={() => {}}
      />,
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders a modal dialog with the title, description and confirm/cancel actions", () => {
    openDialog();

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(screen.getByText("Delete pack?")).toBeInTheDocument();
    expect(
      screen.getByText("This removes the pack for every customer immediately."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
  });

  it("moves focus into the dialog on open", () => {
    render(
      <div>
        <button type="button" data-testid="opener">
          Trigger
        </button>
        <ConfirmDialog
          open
          title="Delete pack?"
          confirmLabel="Delete"
          onConfirm={() => {}}
          onCancel={() => {}}
        />
      </div>,
    );

    const dialog = screen.getByRole("dialog");
    const focusInside = dialog.contains(document.activeElement);
    expect(focusInside).toBe(true);
  });

  it("returns focus to the previously focused element on cancel (Escape)", () => {
    render(
      <div>
        <button type="button" data-testid="opener">
          Trigger
        </button>
        <ConfirmDialog
          open={false}
          title="Delete pack?"
          confirmLabel="Delete"
          onConfirm={() => {}}
          onCancel={() => {}}
        />
      </div>,
    );

    // Focus the trigger, then open — the dialog restores focus to the
    // trigger when it closes.
    const opener = screen.getByTestId("opener");
    opener.focus();

    const { rerender } = render(
      <div>
        <button type="button" data-testid="opener">
          Trigger
        </button>
        <ConfirmDialog
          open
          title="Delete pack?"
          confirmLabel="Delete"
          onConfirm={() => {}}
          onCancel={() => {}}
        />
      </div>,
    );
    rerender(
      <div>
        <button type="button" data-testid="opener">
          Trigger
        </button>
        <ConfirmDialog
          open={false}
          title="Delete pack?"
          confirmLabel="Delete"
          onConfirm={() => {}}
          onCancel={() => {}}
        />
      </div>,
    );

    expect(opener).toHaveFocus();
  });

  it("cancels on Escape", () => {
    const { onCancel, onConfirm } = openDialog();

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("cancels from the cancel button, which stays enabled even while busy", () => {
    const { onCancel } = openDialog({ busy: true });

    const cancelButton = screen.getByRole("button", { name: "Cancel" });
    expect(cancelButton).toBeEnabled();
    fireEvent.click(cancelButton);

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("calls onConfirm from the confirm button", () => {
    const { onConfirm } = openDialog();

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("calls onConfirm at most once on a double click while busy", () => {
    const { onConfirm } = openDialog({ busy: true });

    const confirmButton = screen.getByRole("button", { name: "Delete" });
    fireEvent.click(confirmButton);
    fireEvent.click(confirmButton);

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("keeps Tab focus cycling inside the dialog", () => {
    openDialog();

    const dialog = screen.getByRole("dialog");
    const focusables = dialog.querySelectorAll<HTMLElement>(
      "button:not([disabled])",
    );
    expect(focusables.length).toBeGreaterThanOrEqual(2);
    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    last.focus();
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(first).toHaveFocus();

    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    expect(last).toHaveFocus();
  });
});
