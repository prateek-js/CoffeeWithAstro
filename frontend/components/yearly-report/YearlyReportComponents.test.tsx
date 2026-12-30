/**
 * @jest-environment jsdom
 *
 * Tests for the Yearly Report components (YR-10 + YR-13): picker bounds,
 * cards with and without AI bodies, the degraded banner, the written
 * detail sections, the synthesis gate, the view's 402 → purchase flow, the
 * print component's window.print()/class/title lifecycle, and the
 * plain-English guarantee (no astrology jargon rendered, web or print).
 */
import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { DetailSections } from "./DetailSections";
import {
  HighlightCards,
} from "./HighlightCards";
import { SynthesisSection } from "./SynthesisSection";
import { YearPicker } from "./YearPicker";
import { YearlyReportPrint } from "./YearlyReportPrint";
import { YearlyReportView } from "./YearlyReportView";
import type { YearlyReportResult } from "@/lib/yearly-report";

// --- shared fixture ---------------------------------------------------------

// Raw chart data (identity, periods, transits, rules) deliberately carries
// astrology terms: the report must never render them. Card/section/synthesis
// text is plain English, as the backend now produces it.
const JARGON = /parashari|jaimini|dasha|karaka|sade sati|lens|highlight/i;
const RAW_CHART_TERMS = ["Pushya", "Scorpio", "Sagittarius", "Gajakesari", "Gemini", "Atmakaraka"];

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
        title: "A fresh start in how you show up",
        when: "2026-06-01",
        lens: "parashari",
        tag: "strong",
        driver: "A supportive stretch for confidence begins on 1 June 2026",
        body: "A wave of fortune arrives mid-year.",
      },
      {
        id: "h2",
        title: "A new chapter begins",
        when: "2026-06-15",
        lens: "jaimini",
        tag: "moderate",
        driver: "A new chapter begins on 15 June 2026 and runs to the end of the year",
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
      sections: [{ key: "work", title: "Work and money", body: "A steady climb from June." }],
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
      sections: [{ key: "home", title: "Home and relationships", body: "Quieter, warmer weeks." }],
    },
    rules_matches: [{ name: "Gajakesari", sentiment: "positive", strength: 4, summary: "Jupiter with Moon." }],
    synthesis: { body: "Everything points to a turn in June." },
    degraded: false,
    engine: "free_lite",
    free_questions_remaining: 7,
    token_balance: 42,
    ...overrides,
  };
}

// --- YearPicker -------------------------------------------------------------

describe("YearPicker", () => {
  // Stateful harness: like production, the parent owns the year so a
  // select change actually moves the visible value and framing badge.
  function setup(value: number, min: number, max: number) {
    const onChange = jest.fn();
    function Harness() {
      const [year, setYear] = React.useState(value);
      return (
        <YearPicker
          value={year}
          min={min}
          max={max}
          onChange={(next) => {
            onChange(next);
            setYear(next);
          }}
        />
      );
    }
    const utils = render(<Harness />);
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
    // The visible badge mirrors the selected year's framing.
    expect(screen.getByTestId("yearly-report-year-framing").textContent).toBe("This year");
    fireEvent.change(screen.getByTestId("yearly-report-year-select"), {
      target: { value: "2024" },
    });
    expect(screen.getByTestId("yearly-report-year-framing").textContent).toBe("Looking back");
    fireEvent.change(screen.getByTestId("yearly-report-year-select"), {
      target: { value: "2028" },
    });
    expect(screen.getByTestId("yearly-report-year-framing").textContent).toBe("Looking ahead");
  });

  it("shows the selected year as the visible value", () => {
    setup(2026, 1990, 2031);
    expect(screen.getByTestId("yearly-report-year-value").textContent).toBe("2026");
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

    expect(
      screen.getByText("A new chapter begins on 15 June 2026 and runs to the end of the year"),
    ).toBeTruthy();
  });

  it("does not render a lens label on cards", () => {
    const { container } = render(<HighlightCards highlights={makeResult().highlights} />);
    expect(container.textContent).not.toMatch(/parashari|jaimini|dual lens/i);
  });

  it("renders nothing without highlights", () => {
    const { container } = render(<HighlightCards highlights={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

// --- DetailSections ---------------------------------------------------------

describe("DetailSections", () => {
  it("renders every section under one neutral heading, in order", () => {
    const result = makeResult();
    render(<DetailSections sections={[...result.parashari.sections, ...result.jaimini.sections]} />);

    expect(screen.getByRole("heading", { name: "Your year in detail" })).toBeTruthy();
    expect(screen.getByText("What to expect and where to focus")).toBeTruthy();
    const titles = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual(["Work and money", "Home and relationships"]);
  });

  it("renders nothing when there are no sections (degraded)", () => {
    const { container } = render(<DetailSections sections={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

// --- SynthesisSection -------------------------------------------------------

describe("SynthesisSection", () => {
  it("renders the synthesis body", () => {
    render(<SynthesisSection body="Everything points to a turn in June." />);
    expect(screen.getByTestId("synthesis-body").textContent).toBe("Everything points to a turn in June.");
  });

  it("uses plain-language headings", () => {
    const { container } = render(<SynthesisSection body="Anything." />);
    expect(container.textContent).not.toMatch(JARGON);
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
  const React = jest.requireActual<typeof import("react")>("react");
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
    expect(utils.container.querySelector('[data-testid="yearly-report-identity"]')).toBeNull();
    // The synthesis renders once in the view (the print portal is mounted too).
    const synthesisBodies = utils.container.querySelectorAll('[data-testid="synthesis-body"]');
    expect(synthesisBodies.length).toBe(1);
    expect(synthesisBodies[0].textContent).toContain("turn in June");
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

  it("never renders rule matches (admin-authored astrology text)", async () => {
    mockResults[2026] = makeResult();

    render(<YearlyReportView kundliId="k-1" kundliName="Prateek" birthYear={1990} />);

    await waitFor(() => expect(screen.getByTestId("highlight-cards")).toBeTruthy());
    expect(screen.queryByTestId("yearly-report-rules")).toBeNull();
    expect(document.body.textContent).not.toContain("Gajakesari");
    expect(document.body.textContent).not.toMatch(/Chart findings/i);
  });

  it("renders the written sections under the neutral heading", async () => {
    mockResults[2026] = makeResult();

    render(<YearlyReportView kundliId="k-1" kundliName="Prateek" birthYear={1990} />);

    await waitFor(() => expect(screen.getAllByTestId("detail-sections").length).toBeGreaterThan(0));
    // Web view and print copy each render one block.
    expect(screen.getAllByRole("heading", { name: "Your year in detail" }).length).toBeGreaterThan(0);
    expect(document.body.textContent).toContain("Work and money");
    expect(document.body.textContent).toContain("Home and relationships");
  });

  it("renders no astrology jargon or raw chart data anywhere (web + print)", async () => {
    mockResults[2026] = makeResult();

    render(<YearlyReportView kundliId="k-1" kundliName="Prateek" birthYear={1990} />);

    await waitFor(() => expect(screen.getByTestId("highlight-cards")).toBeTruthy());
    // The print portal is mounted into document.body alongside the web view.
    expect(screen.getByTestId("yearly-report-print-root")).toBeTruthy();
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(JARGON);
    for (const term of RAW_CHART_TERMS) {
      expect(text).not.toContain(term);
    }
  });

  it("stays jargon-free when degraded (cards only)", async () => {
    mockResults[2026] = makeResult({ degraded: true, synthesis: null });
    mockResults[2026].parashari.sections = [];
    mockResults[2026].jaimini.sections = [];

    render(<YearlyReportView kundliId="k-1" kundliName="Prateek" birthYear={1990} />);

    await waitFor(() => expect(screen.getByTestId("yearly-report-degraded-banner")).toBeTruthy());
    expect(screen.queryByTestId("detail-sections")).toBeNull();
    expect(document.body.textContent ?? "").not.toMatch(JARGON);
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
    expect(root.textContent).toContain("Prateek — 2026");
    expect(root.textContent).toContain("not medical, legal, or financial");
  });

  it("prints the written sections and no jargon or raw chart data", () => {
    render(<YearlyReportPrint result={makeResult()} kundliName="Prateek" />);

    const text = screen.getByTestId("yearly-report-print-root").textContent ?? "";
    expect(text).toContain("Your year in detail");
    expect(text).toContain("Work and money");
    expect(text).toContain("Home and relationships");
    expect(text).not.toMatch(JARGON);
    for (const term of RAW_CHART_TERMS) {
      expect(text).not.toContain(term);
    }
  });

  it("omits the detail block from the printout when there are no sections", () => {
    const degraded = makeResult({ degraded: true });
    degraded.parashari.sections = [];
    degraded.jaimini.sections = [];
    render(<YearlyReportPrint result={degraded} kundliName="Prateek" />);

    expect(screen.getByTestId("yearly-report-print-root").textContent).not.toContain("Your year in detail");
  });
});
