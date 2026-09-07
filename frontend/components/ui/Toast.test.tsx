/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

import { ToastProvider, useToast } from "./ToastProvider";

function showToastViaHook(props: { title: string; message?: string; duration?: number }) {
  let capturedShowToast: ((t: { title: string; message?: string; duration?: number }) => string) | null =
    null;
  function Probe() {
    const { showToast } = useToast();
    capturedShowToast = showToast;
    return null;
  }
  render(
    <ToastProvider>
      <Probe />
    </ToastProvider>,
  );
  return { showToast: capturedShowToast!, rerenderProps: props };
}

describe("ToastProvider / useToast", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("throws when useToast is used outside ToastProvider", () => {
    function Orphan() {
      useToast();
      return null;
    }
    const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Orphan />)).toThrow("useToast must be used within a ToastProvider");
    consoleErrorSpy.mockRestore();
  });

  it("renders a shown toast with title and message", () => {
    function Probe() {
      const { showToast } = useToast();
      return (
        <button
          onClick={() =>
            showToast({ title: "Cosmic alert", message: "Mars enters Leo", duration: 0 })
          }
        >
          fire
        </button>
      );
    }
    render(
      <ToastProvider>
        <Probe />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "fire" }));

    expect(screen.getByText("Cosmic alert")).toBeInTheDocument();
    expect(screen.getByText("Mars enters Leo")).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("auto-dismisses after the configured duration", async () => {
    function Probe() {
      const { showToast } = useToast();
      return (
        <button
          onClick={() => showToast({ title: "Brew ready", duration: 6000 })}
        >
          fire
        </button>
      );
    }
    render(
      <ToastProvider>
        <Probe />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "fire" }));
    expect(screen.getByText("Brew ready")).toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(6100);
    });

    await waitFor(() => {
      expect(screen.queryByText("Brew ready")).not.toBeInTheDocument();
    });
  });

  it("dismisses immediately via the close button", () => {
    function Probe() {
      const { showToast } = useToast();
      return (
        <button onClick={() => showToast({ title: "Sticky note", duration: 0 })}>
          fire
        </button>
      );
    }
    render(
      <ToastProvider>
        <Probe />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "fire" }));
    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));

    // The close button plays a 300ms exit transition before unmounting.
    act(() => {
      jest.advanceTimersByTime(300);
    });

    expect(screen.queryByText("Sticky note")).not.toBeInTheDocument();
  });

  it("caps the visible stack at 3, dropping the oldest", () => {
    function Probe() {
      const { showToast } = useToast();
      return (
        <button
          onClick={() => {
            showToast({ title: "One", duration: 0 });
            showToast({ title: "Two", duration: 0 });
            showToast({ title: "Three", duration: 0 });
            showToast({ title: "Four", duration: 0 });
          }}
        >
          fire
        </button>
      );
    }
    render(
      <ToastProvider>
        <Probe />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "fire" }));

    expect(screen.getByText("Four")).toBeInTheDocument();
    expect(screen.queryByText("One")).not.toBeInTheDocument();
    // Every toast carries role="status" — assert the stack is capped at 3.
    expect(screen.getAllByRole("status")).toHaveLength(3);
  });
});
