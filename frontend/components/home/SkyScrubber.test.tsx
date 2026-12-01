/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, fireEvent } from "@testing-library/react";

import { addMonthsClamped } from "@/lib/live-sky";
import { SkyScrubber } from "./SkyScrubber";

// A month-end instant on purpose: +1 month from Jan 31 must clamp to Feb 28
// (the addMonthsClamped contract), never roll over into March.
const BASE = new Date(2027, 0, 31, 18, 45, 0);

function renderScrubber(overrides?: {
  value?: Date;
  isLive?: boolean;
  onChange?: (date: Date) => void;
  onBackToToday?: () => void;
}) {
  // `jest.fn()` widened through ?? loses `.mock` under tsc; the annotation
  // on the fallback call site keeps both locals honest jest.Mocks.
  const onChange = (overrides?.onChange ?? jest.fn()) as jest.Mock;
  const onBackToToday = (overrides?.onBackToToday ?? jest.fn()) as jest.Mock;
  render(
    <SkyScrubber
      value={overrides?.value ?? BASE}
      isLive={overrides?.isLive ?? true}
      onChange={onChange}
      onBackToToday={onBackToToday}
    />,
  );
  return { onChange, onBackToToday };
}

describe("SkyScrubber", () => {
  it("renders a slider with marked stops Today, +1 month and +1 year", () => {
    renderScrubber();

    const slider = screen.getByRole("slider", { name: /sky time/i });
    expect(slider).toHaveAttribute("min", "0");
    expect(slider).toHaveAttribute("max", "2");
    expect(slider).toHaveAttribute("step", "1");

    const marks = screen.getAllByTestId("sky-scrub-stop");
    expect(marks.map((m) => m.textContent)).toEqual(["Today", "+1 month", "+1 year"]);
  });

  it("while live the slider sits on the Today stop", () => {
    renderScrubber();

    expect(screen.getByRole("slider")).toHaveValue("0");
  });

  it("moving to the +1 month stop calls onChange with the month-clamped date", () => {
    const { onChange } = renderScrubber();

    fireEvent.change(screen.getByRole("slider"), { target: { value: "1" } });

    expect(onChange).toHaveBeenCalledTimes(1);
    const received = onChange.mock.calls[0][0] as Date;
    const expected = addMonthsClamped(BASE, 1);
    // Local-time equality (same fields, constructed with new Date(y,m,d)).
    expect(received.getFullYear()).toBe(expected.getFullYear());
    expect(received.getMonth()).toBe(expected.getMonth());
    expect(received.getDate()).toBe(expected.getDate());
    expect(received.getHours()).toBe(expected.getHours());
    expect(received.getMinutes()).toBe(expected.getMinutes());
    // Jan 31 + 1 month clamps into February, never March.
    expect(received.getMonth()).toBe(1);
    expect(received.getDate()).toBe(28);
  });

  it("moving to the +1 year stop calls onChange one year out", () => {
    const { onChange } = renderScrubber();

    fireEvent.change(screen.getByRole("slider"), { target: { value: "2" } });

    const received = onChange.mock.calls[0][0] as Date;
    expect(received.getFullYear()).toBe(2028);
    expect(received.getMonth()).toBe(0);
    expect(received.getDate()).toBe(31);
  });

  it("dragging out then back to the Today stop resumes live via onBackToToday", () => {
    // Real sequence: the section mounts live, the visitor drags to +1 month
    // (which is what pins the sky), then drags the thumb back to Today.
    const { onBackToToday, onChange } = renderScrubber({ isLive: true });

    fireEvent.change(screen.getByRole("slider"), { target: { value: "1" } });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onBackToToday).not.toHaveBeenCalled();

    fireEvent.change(screen.getByRole("slider"), { target: { value: "0" } });

    // The Today stop clears the pin (same as the button) — a thumb sitting
    // on "Today" over scrubbed data would break picture-data agreement.
    expect(onBackToToday).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("forward stops are measured from the base instant, not the scrubbed value", () => {
    const { onChange } = renderScrubber({ isLive: false });

    // Drag to +1 month, then to +1 year: both from the same live base, so
    // the second stop is base + 12 months (not scrubbed + 12).
    fireEvent.change(screen.getByRole("slider"), { target: { value: "1" } });
    fireEvent.change(screen.getByRole("slider"), { target: { value: "2" } });

    const second = onChange.mock.calls[1][0] as Date;
    const expected = addMonthsClamped(BASE, 12);
    expect(second.getFullYear()).toBe(expected.getFullYear());
    expect(second.getMonth()).toBe(expected.getMonth());
    expect(second.getDate()).toBe(expected.getDate());
  });

  it("the Back to today button is absent while live", () => {
    renderScrubber({ isLive: true });

    expect(screen.queryByRole("button", { name: /back to today/i })).not.toBeInTheDocument();
  });

  it("the Back to today button appears only when not live and calls onBackToToday", () => {
    const { onBackToToday } = renderScrubber({ isLive: false });

    const button = screen.getByRole("button", { name: /back to today/i });
    fireEvent.click(button);

    expect(onBackToToday).toHaveBeenCalledTimes(1);
  });
});
