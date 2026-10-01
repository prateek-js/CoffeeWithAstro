/**
 * TASK-037 component tests for `UpgradePrompt` — the reusable upsell
 * banner. The disabled-CTA case is the regression guard for the 2026-10
 * review's Critical #2 mobile fix (a double-tapped Unlock must not fire
 * the purchase handler twice).
 */
import { fireEvent, render, screen } from "@testing-library/react-native";

import { UpgradePrompt } from "../UpgradePrompt";

describe("UpgradePrompt", () => {
  it("renders title and message with the default CTA label", () => {
    render(<UpgradePrompt title="Unlock This Chart" message="3D view for 7 days." />);

    expect(screen.getByText("Unlock This Chart")).toBeTruthy();
    expect(screen.getByText("3D view for 7 days.")).toBeTruthy();
    expect(screen.getByText("Buy tokens")).toBeTruthy();
  });

  it("with no onCtaPress, tapping swaps the CTA for 'Coming soon'", () => {
    render(<UpgradePrompt title="Title" message="Message" />);

    fireEvent.press(screen.getByText("Buy tokens"));
    expect(screen.getByText("Coming soon")).toBeTruthy();
    expect(screen.queryByText("Buy tokens")).toBeNull();
  });

  it("with onCtaPress, tapping calls the handler once", () => {
    const onCtaPress = jest.fn();
    render(
      <UpgradePrompt title="Title" message="Message" ctaLabel="Unlock" onCtaPress={onCtaPress} />,
    );

    fireEvent.press(screen.getByText("Unlock"));
    expect(onCtaPress).toHaveBeenCalledTimes(1);
  });

  it("disabled CTA ignores presses (Critical #2 re-entrancy guard)", () => {
    const onCtaPress = jest.fn();
    render(
      <UpgradePrompt
        title="Title"
        message="Message"
        ctaLabel="Processing…"
        onCtaPress={onCtaPress}
        disabled
      />,
    );

    // The handler must not fire even on a second, rapid tap.
    fireEvent.press(screen.getByText("Processing…"));
    fireEvent.press(screen.getByText("Processing…"));
    expect(onCtaPress).not.toHaveBeenCalled();
  });

  it("disabled CTA never enters the 'Coming soon' placeholder state", () => {
    render(<UpgradePrompt title="Title" message="Message" disabled />);

    fireEvent.press(screen.getByText("Buy tokens"));
    expect(screen.queryByText("Coming soon")).toBeNull();
  });
});
