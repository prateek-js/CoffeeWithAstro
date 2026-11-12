/**
 * @jest-environment jsdom
 *
 * Tests for the Yearly Report components (YR-10 + YR-13): picker bounds,
 * cards with and without AI bodies, the degraded banner, lens facts, the
 * synthesis gate, the view's 402 → purchase flow, and the print
 * component's window.print()/class/title lifecycle.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import {
  HighlightCards,
} from "./HighlightCards";
import { LensSection } from "./LensSection";
import { SynthesisSection } from "./SynthesisSection";
import { YearPicker } from "./YearPicker";
import { YearlyReportPrint } from "./YearlyReportPrint";
import { YearlyReportView } from "./YearlyReportView";
import type { YearlyReportResult } from "@/lib/yearly-report";

// --- shared fixture ---------------------------------------------------------

function makeResult(overrides: Partial<YearlyReportResult> = {}): YearlyReportResult {
  return {
    year: 2026,
    framing: "current",
    identity: {
      rashi: "Cancer",
      nakshatra: "Pushya",
      pada: 2,
      lagna: "Scorpio",
      atmakaraka_planet: "Sun",
      atmakaraka_sign: "Leo",
    },
    highlights: [
      {
        id: "h1",
        title: "Jupiter enters your house of self",
        when: "2026-06-01",
        lens: "parashari",
        tag: "strong",
        driver: "Jupiter enters sidereal Cancer on 2026-06-01 — house 1 from your Moon",
        body: "A wave of fortune arrives mid-year.",
      },
      {
        id: "h2",
        title: "A new chapter begins",
        when: "2026-06-15",
        lens: "parashari",
        tag: "moderate",
        driver: "Venus Mahadasha begins 2026-06-15",
        body: null,
      },
    ],
    parashari: {
      periods: [{ level: "maha", lord: "Venus", start: "2026-06-15", end: "2026-12-31" }],
      transits: [
        {
          planet: "Jupiter",
          date: "2026-06-01",
          from_sign: "Gemini",
          to_sign: "Cancer",
          house_from_lagna: 9,
          house_from_moon: 1,
        },
      ],
      sade_sati: { phase_at_start: "Inactive", phase_at_end: "Rising", changed: true },
      sections: [{ key: "dasha", title: "Your dasha story", body: "Venus took the wheel." }],
    },
    jaimini: {
      chara_dasha: [
        { sign: "Sagittarius", level: "maha", start: "2026-01-01", end: "2026-12-31", house_from_lagna: 2 },
      ],
      gochar: [
        {
          karaka: "AmK",
          planet: "Jupiter",
          sign: "Cancer",
          starts_on: "2026-01-01",
          ends_on: "2026-06-01",
          relation: "aspects",
          target: "karaka sign",
          kind: "success",
        },
      ],
      sections: [],
    },
    rules_matches: [{ name: "Gajakesari", sentiment: "positive", strength: 4, summary: "Jupiter with Moon." }],
    synthesis: { body: "Both lenses point to a June turn." },
    degraded: false,
    engine: "free_lite",
    free_questions_remaining: 7,
    token_balance: 42,
    ...overrides,
  };
}

// --- YearPicker -------------------------------------------------------------

describe("YearPicker", () => {
  function setup(value: number, min: number, max: number) {
    const onChange = jest.fn();
    const utils = render(
      <YearPicker value={value} min={min} max={max} onChange={onChange} />,
    );
    return { onChange, ...utils };
  }

  it("offers every year between min and max, newest first", () => {
    setup(2026, 1990, 2031);
    const options = screen.getAllByRole("option").map((o) => Number(o.textContent?.slice(0, 4)));
    expect(options[0]).toBe(2031);
    expect(options).toContain(1990);
    expect(options).toHaveLength(42);
  });

  it("steps down and clamps at min", () => {
    const { onChange } = setup(1990, 1990, 2031);
    fireEvent.click(screen.getByTestId("yearly-report-year-down"));
    expect(onChange).not.toHaveBeenCalled(); // already at min → button disabled
    expect(screen.getByTestId("yearly-report-year-down")).toBeDisabled();
  });

  it("steps up and clamps at max", () => {
    const first = setup(2031, 1990, 2031);
    expect(screen.getByTestId("yearly-report-year-up")).toBeDisabled();
    first.unmount();

    const { onChange } = setup(2026, 1990, 2031);
    fireEvent.click(screen.getByTestId("yearly-report-year-up"));
    expect(onChange).toHaveBeenCalledWith(2027);
  });

  it("labels past and future years", () => {
    setup(2026, 1990, 2031);
    expect(screen.getByText(/2024 — Looking back/)).toBeTruthy();
    expect(screen.getByText(/2028 — Looking ahead/)).toBeTruthy();
  });

  it("selecting an option reports the year", () => {
    const { onChange } = setup(2026, 1990, 2031);
    fireEvent.change(screen.getByTestId("yearly-report-year-select"), {
      target: { value: "2023" },
    });
    expect(onChange).toHaveBeenCalledWith(2023);
  });
});

// --- HighlightCards ---------------------------------------------------------

describe("HighlightCards", () => {
  it("renders cards with the AI body", () => {
    render(<HighlightCards highlights={makeResult().highlights} />);

    expect(screen.getByText("A wave of fortune arrives mid-year.")).toBeTruthy();
    expect(screen.getByText("Strong")).toBeTruthy();
    expect(screen.getByText("1 Jun 2026")).toBeTruthy();
  });

  it("falls back to the driver line when body is null (degraded)", () => {
    render(<HighlightCards highlights={makeResult().highlights} />);

    expect(screen.getByText("Venus Mahadasha begins 2026-06-15")).toBeTruthy();
  });

  it("renders nothing without highlights", () => {
    const { container } = render(<HighlightCards highlights={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

// --- LensSection ------------------------------------------------------------

describe("LensSection", () => {
  it("renders the Parashari facts and AI sections", () => {
    render(<LensSection title="The Parashari lens" subtitle="sub" parashari={makeResult().parashari} />);

    expect(screen.getByTestId("parashari-periods").textContent).toContain("Venus");
    expect(screen.getByTestId("parashari-transits").textContent).toContain("Gemini → Cancer");
    expect(screen.getByTestId("parashari-sade-sati").textContent).toContain("changed during the year");
    expect(screen.getByText("Your dasha story")).toBeTruthy();
  });

  it("renders the Jaimini facts", () => {
    render(<LensSection title="The Jaimini lens" subtitle="sub" jaimini={makeResult().jaimini} />);

    expect(screen.getByTestId("jaimini-chara-dasha").textContent).toContain("Sagittarius");
    expect(screen.getByTestId("jaimini-gochar").textContent).toContain("career & advisers point");
  });

  it("shows no AI sections when degraded", () => {
    const degraded = makeResult();
    degraded.parashari.sections = [];

    render(<LensSection title="The Parashari lens" subtitle="sub" parashari={degraded.parashari} />);

    expect(screen.getByTestId("lens-sections")).toBeEmptyDOMElement();
  });
});

// --- SynthesisSection -------------------------------------------------------

describe("SynthesisSection", () => {
  it("renders the synthesis body", () => {
    render(<SynthesisSection body="Both lenses point to a June turn." />);
    expect(screen.getByTestId("synthesis-body").textContent).toBe("Both lenses point to a June turn.");
  });

  it("renders nothing when synthesis is absent", () => {
    const { container } = render(<SynthesisSection body={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});

// --- YearlyReportView ---------------------------------------------------------

jest.mock("@/components/subscription/TokenPurchaseModal", () => ({
  TokenPurchaseModal: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? <div data-testid="purchase-modal" /> : null,
}));

const mockGenerate = jest.fn();

// The mock hook hands out the mutable `mockResults` object; a re-render is
// forced after each generate so mutations become visible (the real hook
// re-renders via useState).
jest.mock("@/hooks/useYearlyReport", () => {
  const React = require("react");
  return {
    useYearlyReport: () => {
      const [, force] = React.useReducer((x: number) => x + 1, 0);
      return {
        results: mockResults,
        quota: null,
        loading: false,
        error: null,
        generate: async (...args: unknown[]) => {
          const outcome = await mockGenerate(...args);
          force();
          return outcome;
        },
        clearError: jest.fn(),
      };
    },
  };
});

let mockResults: Record<number, YearlyReportResult> = {};

describe("YearlyReportView", () => {
  beforeEach(() => {
    mockResults = {};
    mockGenerate.mockReset();
    mockGenerate.mockResolvedValue({ kind: "success", cached: false });
  });

  it("auto-generates the current year on mount and renders the report", async () => {
    mockGenerate.mockImplementation(async (_year: number) => {
      mockResults[2026] = makeResult();
      return { kind: "success", cached: false };
    });

    const utils = render(<YearlyReportView kundliId="k-1" kundliName="Prateek" birthYear={1990} />);

    await waitFor(() =>
      expect(utils.container.querySelector('[data-testid="highlight-cards"]')).toBeTruthy(),
    );
    expect(mockGenerate).toHaveBeenCalledWith(2026);
    expect(utils.container.querySelector('[data-testid="yearly-report-identity"]')?.textContent).toContain("Cancer");
    // The synthesis renders once in the view (the print portal is mounted too).
    const synthesisBodies = utils.container.querySelectorAll('[data-testid="synthesis-body"]');
    expect(synthesisBodies.length).toBe(1);
    expect(synthesisBodies[0].textContent).toContain("June turn");
  });

  it("shows the degraded banner and still renders the facts", async () => {
    mockGenerate.mockImplementation(async (_year: number) => {
      mockResults[2026] = makeResult({ degraded: true, synthesis: null });
      mockResults[2026].highlights = mockResults[2026].highlights.map((h) => ({ ...h, body: null }));
      return { kind: "success", cached: false };
    });

    render(<YearlyReportView kundliId="k-1" kundliName="Prateek" birthYear={1990} />);

    await waitFor(() => expect(screen.getByTestId("yearly-report-degraded-banner")).toBeTruthy());
    expect(screen.getByTestId("highlight-cards")).toBeTruthy();
    expect(screen.queryByTestId("synthesis-section")).toBeNull();
  });

  it("opens the token purchase flow on 402 (notice first, modal on its CTA)", async () => {
    mockGenerate.mockResolvedValue({ kind: "quota_exhausted" });

    render(<YearlyReportView kundliId="k-1" kundliName="Prateek" birthYear={1990} />);

    // The 402 outcome surfaces the insufficient-tokens notice…
    await waitFor(() => expect(screen.getByTestId("insufficient-tokens")).toBeTruthy());
    // …whose CTA opens the purchase modal.
    fireEvent.click(screen.getByRole("button", { name: "Get more tokens" }));
    expect(screen.getByTestId("purchase-modal")).toBeTruthy();
  });

  it("regenerate calls generate with force", async () => {
    mockResults[2026] = makeResult();

    render(<YearlyReportView kundliId="k-1" kundliName="Prateek" birthYear={1990} />);

    await waitFor(() => expect(screen.getByTestId("yearly-report-regenerate")).toBeTruthy());
    fireEvent.click(screen.getByTestId("yearly-report-regenerate"));
    await waitFor(() =>
      expect(mockGenerate).toHaveBeenCalledWith(2026, { force: true }),
    );
  });

  it("shows chart findings", async () => {
    mockResults[2026] = makeResult();

    render(<YearlyReportView kundliId="k-1" kundliName="Prateek" birthYear={1990} />);

    await waitFor(() => expect(screen.getByTestId("yearly-report-rules")).toBeTruthy());
    expect(screen.getByTestId("yearly-report-rules").textContent).toContain("Gajakesari");
  });
});

// --- YearlyReportPrint --------------------------------------------------------

describe("YearlyReportPrint", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    document.title = "Original Title";
  });

  it("is disabled without a result", () => {
    render(<YearlyReportPrint result={null} kundliName="Prateek" />);
    expect(screen.getByTestId("yearly-report-download")).toBeDisabled();
  });

  it("calls window.print once, sets the printing class, and restores on afterprint", () => {
    const printSpy = jest.spyOn(window, "print").mockImplementation(() => {});
    render(<YearlyReportPrint result={makeResult()} kundliName="Prateek's Chart" />);

    fireEvent.click(screen.getByTestId("yearly-report-download"));

    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(document.body.classList.contains("printing-yearly-report")).toBe(true);
    expect(document.title).toBe("yearly-report-prateek-s-chart-2026");

    fireEvent(window, new Event("afterprint"));
    expect(document.body.classList.contains("printing-yearly-report")).toBe(false);
    expect(document.title).toBe("Original Title");
    printSpy.mockRestore();
  });

  it("portals the printable copy with the print root classes", () => {
    render(<YearlyReportPrint result={makeResult()} kundliName="Prateek" />);

    const root = screen.getByTestId("yearly-report-print-root");
    expect(root.classList.contains("print-dossier")).toBe(true);
    expect(root.classList.contains("yearly-print-root")).toBe(true);
    // The cover block carries the identity.
    expect(root.textContent).toContain("Prateek — 2026");
    expect(root.textContent).toContain("not medical, legal, or financial");
  });
});
