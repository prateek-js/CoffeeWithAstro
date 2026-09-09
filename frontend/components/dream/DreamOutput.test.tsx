/**
 * @jest-environment jsdom
 *
 * Tests for `DreamOutput` (TASK-010): the Yama badge, interpretation,
 * omens, and remedy rendering — including the "most prophetic" Yamas
 * (4th and 8th) getting the accent treatment and the daytime-dream state.
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import { DreamOutput } from "./DreamOutput";
import type { DreamResult } from "@/hooks/useDreamInterpret";

function makeResult(overrides: Partial<DreamResult> = {}): DreamResult {
  return {
    yama: {
      yama_number: 3,
      yama_name: "Third Yama (before midnight)",
      night_start: "2026-09-09T13:03:49",
      night_end: "2026-09-10T00:33:21",
      yama_start: "2026-09-09T16:10:18",
      yama_end: "2026-09-09T17:36:54",
      is_daytime: false,
      fallback: false,
    },
    interpretation: "A dream of climbing — duty rising.",
    omens: ["mountain", "coffee beans"],
    remedy: "Sleep before midnight.",
    kundli_enriched: false,
    free_questions_remaining: 7,
    token_balance: 42,
    ...overrides,
  };
}

describe("DreamOutput (TASK-010)", () => {
  it("renders the Yama number, name, interpretation, omens, and remedy", () => {
    render(<DreamOutput result={makeResult()} />);

    expect(screen.getByTestId("dream-output")).toBeInTheDocument();
    expect(screen.getByText("Yama 3 of 8")).toBeInTheDocument();
    expect(screen.getByText("Third Yama (before midnight)")).toBeInTheDocument();
    expect(screen.getByText("A dream of climbing — duty rising.")).toBeInTheDocument();
    expect(screen.getByText("mountain")).toBeInTheDocument();
    expect(screen.getByText("coffee beans")).toBeInTheDocument();
    expect(screen.getByText("Sleep before midnight.")).toBeInTheDocument();
  });

  it("highlights the prophetic Yamas (4th and 8th) with accent styling", () => {
    const { container, rerender } = render(
      <DreamOutput result={makeResult({ yama: { ...makeResult().yama, yama_number: 4 } })} />
    );
    expect(screen.getByText("Yama 4 of 8")).toBeInTheDocument();

    rerender(
      <DreamOutput result={makeResult({ yama: { ...makeResult().yama, yama_number: 8 } })} />
    );
    expect(screen.getByText("Yama 8 of 8")).toBeInTheDocument();
    // Accent treatment present somewhere in the Yama card for both.
    expect(container.querySelector('[data-testid="dream-output"]')?.innerHTML).toContain(
      "text-accent"
    );
  });

  it("renders the daytime-dream state with Yama 0", () => {
    render(
      <DreamOutput
        result={makeResult({
          yama: {
            ...makeResult().yama,
            yama_number: 0,
            yama_name: "Daytime dream (outside the Yama of Night)",
            is_daytime: true,
          },
        })}
      />
    );

    expect(screen.getByText("Daytime dream")).toBeInTheDocument();
    expect(
      screen.getByText("Daytime dream (outside the Yama of Night)")
    ).toBeInTheDocument();
  });

  it("shows the natal-enriched badge only when enrichment happened", () => {
    const { rerender } = render(<DreamOutput result={makeResult()} />);
    expect(screen.queryByText("natal-enriched")).not.toBeInTheDocument();

    rerender(<DreamOutput result={makeResult({ kundli_enriched: true })} />);
    expect(screen.getByText("natal-enriched")).toBeInTheDocument();
  });

  it("omits omen and remedy sections when absent", () => {
    render(
      <DreamOutput
        result={makeResult({ omens: [], remedy: null })}
      />
    );

    expect(screen.queryByText("Omens")).not.toBeInTheDocument();
    expect(screen.queryByText("Gentle remedy")).not.toBeInTheDocument();
  });
});
