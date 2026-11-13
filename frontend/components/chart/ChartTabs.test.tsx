/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { ChartTabs } from "@/components/chart/ChartTabs";
import { CommandPalette } from "@/components/command/CommandPalette";
import { CommandProvider, useCommandPaletteOpen } from "@/components/command/CommandProvider";
import type { ChartData } from "@/types/chart";

const mockChart: ChartData = {
  kundli_id: "k-1",
  house_system: "P",
  planets: [
    {
      planet_id: 0,
      name: "Sun",
      longitude: 45.25,
      sign_index: 1,
      sign_name: "Taurus",
      degree_in_sign: 15.25,
      nakshatra_index: 3,
      nakshatra_name: "Rohini",
      pada: 2,
      retrograde: false,
      speed: 0.98,
      dignity: "neutral",
      house_number: 1,
    },
    {
      planet_id: -1,
      name: "Ascendant",
      longitude: 40,
      sign_index: 1,
      sign_name: "Taurus",
      degree_in_sign: 10,
      nakshatra_index: 3,
      nakshatra_name: "Rohini",
      pada: 2,
      retrograde: false,
      speed: 0,
      house_number: 1,
    },
  ],
  house_cusps: {
    cusps: [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330],
    ascendant: 40,
    mc: 130,
    house_system: "P",
    fallback: false,
  },
  divisional_charts: {},
  dashas: { dashas: [] },
  kp_cusps: [],
  kp_planet_sublords: [],
  kp_significators: {},
  chalit: [],
};

const mockTransitChart: ChartData = {
  ...mockChart,
  planets: [
    {
      ...mockChart.planets[1],
    },
  ],
  transit_planets: [
    {
      planet_id: 6,
      name: "Saturn",
      longitude: 45.5,
      sign_index: 1,
      sign_name: "Taurus",
      degree_in_sign: 15.5,
      nakshatra_index: 3,
      nakshatra_name: "Rohini",
      pada: 2,
      retrograde: true,
      speed: -0.05,
    },
  ],
};

jest.mock("@/hooks/useChart", () => ({
  useChart: () => ({
    chart: mockChart,
    loading: false,
    error: null,
    houseSystem: "P",
    setHouseSystem: jest.fn(),
  }),
}));

jest.mock("@/hooks/useTransitChart", () => ({
  useTransitChart: () => ({
    chart: mockTransitChart,
    loading: false,
    error: null,
    transitDate: "2026-09-30",
  }),
}));

jest.mock("@/components/chart/TransitChart", () => ({
  TransitChart: ({ kundliId, natalChart }: { kundliId: string; natalChart?: { kundli_id: string } | null }) => (
    <div data-testid="mock-transit-chart" data-kundli-id={kundliId} data-natal-kundli={natalChart?.kundli_id}>
      Merged Transit Chart
    </div>
  ),
}));

jest.mock("@/components/chart/ThreeDChartViewer", () => ({
  ThreeDChartViewer: () => <div data-testid="mock-three-d-viewer">3D Celestial Viewer</div>,
}));

// TASK-039: chart views are governed by runtime feature flags. Default: every
// flag available; tests override per key via `mockAccess`.
let mockAccess: Record<string, string> = {};
const accessOf = (key: string) => mockAccess[key] ?? "available";
jest.mock("@/components/feature-flags/FeatureFlagsProvider", () => ({
  useFeature: (key: string) => ({ access: accessOf(key), mode: null }),
  useFeatureAccess: () =>
    new Proxy({}, { get: (_target, key: string) => accessOf(key) }),
}));

// Views live in a dropdown menu: open it, then pick the view.
function openMenu() {
  if (!screen.queryByRole("menu")) fireEvent.click(screen.getByTestId("chart-view-menu"));
}

function openView(view: string) {
  openMenu();
  fireEvent.click(screen.getByTestId(`chart-tab-${view}`));
}

const currentView = () => screen.getByTestId("chart-view-current");

// A hidden view must be absent from the menu (not just from a closed one).
function expectViewAbsent(view: string) {
  openMenu();
  expect(screen.queryByTestId(`chart-tab-${view}`)).not.toBeInTheDocument();
}

describe("ChartTabs", () => {
  beforeEach(() => {
    mockAccess = {};
  });

  it("shows one view button and keeps the other views in a menu until it is opened", () => {
    render(<ChartTabs kundliId="k-1" />);

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(currentView()).toHaveTextContent("North Indian");
    expect(screen.getByTestId("chart-view-section")).toHaveTextContent("Charts");
    expect(screen.queryByTestId("chart-tab-dasha")).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "KP" })).not.toBeInTheDocument();
  });

  it("groups the menu into Charts, Timing and Analysis (TASK-016)", () => {
    render(<ChartTabs kundliId="k-1" />);
    openMenu();

    for (const section of ["charts", "timing", "analysis"]) {
      expect(screen.getByTestId(`chart-section-${section}`)).toBeInTheDocument();
    }
    const items = screen.getAllByRole("menuitemradio").map((item) => item.getAttribute("data-testid"));
    expect(items).toEqual([
      "chart-tab-north", "chart-tab-south", "chart-tab-divisional", "chart-tab-threeD",
      "chart-tab-dasha", "chart-tab-saturn", "chart-tab-transit",
      "chart-tab-navatara", "chart-tab-kp",
    ]);
    expect(screen.getByTestId("chart-tab-threeD")).toHaveTextContent("3D Celestial");
    expect(screen.getByTestId("chart-tab-north")).toHaveAttribute("aria-checked", "true");
    // Moon Transit and Timeline were merged into the single Transit tab.
    expect(screen.queryByTestId("chart-tab-moonTransit")).not.toBeInTheDocument();
    expect(screen.queryByTestId("chart-tab-timeline")).not.toBeInTheDocument();
  });

  it("names the open view and its section on the button, and closes the menu after a pick", () => {
    render(<ChartTabs kundliId="k-1" />);

    openView("transit");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(currentView()).toHaveTextContent("Transit");
    expect(screen.getByTestId("chart-view-section")).toHaveTextContent("Timing");
    expect(screen.getByTestId("mock-transit-chart")).toBeInTheDocument();

    openMenu();
    expect(screen.getByTestId("chart-tab-transit")).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("chart-tab-north")).toHaveAttribute("aria-checked", "false");
  });

  it("closes the menu with Escape and when clicking elsewhere", () => {
    render(<ChartTabs kundliId="k-1" />);

    openMenu();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(screen.getByTestId("chart-view-menu")).toHaveFocus();

    openMenu();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("moves between menu items with the arrow keys", () => {
    render(<ChartTabs kundliId="k-1" />);
    openMenu();

    // Opening focuses the current view; ArrowDown moves on, ArrowUp wraps back past the first.
    expect(screen.getByTestId("chart-tab-north")).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "ArrowDown" });
    expect(screen.getByTestId("chart-tab-south")).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "ArrowUp" });
    fireEvent.keyDown(screen.getByRole("menu"), { key: "ArrowUp" });
    expect(screen.getByTestId("chart-tab-kp")).toHaveFocus();
  });

  it("keeps the toolbar in view while the page scrolls", () => {
    render(<ChartTabs kundliId="k-1" />);
    expect(screen.getByTestId("chart-toolbar")).toHaveClass("sticky");
  });

  it("hides the planet table until asked", () => {
    render(<ChartTabs kundliId="k-1" />);

    expect(screen.getByTestId("planets-toggle")).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("planet-compact-card")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("planets-toggle"));
    expect(screen.getByTestId("planets-toggle")).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("planet-compact-card")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("planets-toggle"));
    expect(screen.queryByTestId("planet-compact-card")).not.toBeInTheDocument();
  });

  it("opens and closes the expanded chart modal when the Expand button is clicked", () => {
    render(<ChartTabs kundliId="k-1" />);

    const expandBtn = screen.getByTestId("expand-chart-button");
    expect(expandBtn).toBeInTheDocument();

    fireEvent.click(expandBtn);
    expect(screen.getByRole("dialog", { name: "North Indian Birth Chart" })).toBeInTheDocument();

    const closeBtn = screen.getByTestId("close-expanded-chart");
    fireEvent.click(closeBtn);
    expect(screen.queryByRole("dialog", { name: "North Indian Birth Chart" })).not.toBeInTheDocument();
  });

  it("switches to Transit when initialView arrives while already mounted", () => {
    // The nav lives in the layout: clicking Moon Transit ON the chart page
    // keeps ChartTabs mounted and only changes the prop.
    const { rerender } = render(<ChartTabs kundliId="k-1" />);
    expect(currentView()).toHaveTextContent("North Indian");

    rerender(<ChartTabs kundliId="k-1" initialView="transit" />);

    expect(currentView()).toHaveTextContent("Transit");
    expect(screen.getByTestId("mock-transit-chart")).toBeInTheDocument();
  });

  it("returns to North Indian when the view param is removed while mounted", () => {
    const { rerender } = render(<ChartTabs kundliId="k-1" initialView="transit" />);
    expect(currentView()).toHaveTextContent("Transit");

    rerender(<ChartTabs kundliId="k-1" />);

    expect(currentView()).toHaveTextContent("North Indian");
  });

  it("opens the Transit view when initialView is passed (?view=transit)", () => {
    render(<ChartTabs kundliId="k-1" initialView="transit" />);

    expect(currentView()).toHaveTextContent("Transit");
    expect(screen.getByTestId("mock-transit-chart")).toBeInTheDocument();
  });

  it("ignores an unknown initialView and opens North Indian", () => {
    render(<ChartTabs kundliId="k-1" initialView="nonsense" />);

    expect(currentView()).toHaveTextContent("North Indian");
  });

  it("falls back to the first visible view when initialView's flag is hidden", () => {
    mockAccess = { transit_chart: "hidden" };
    render(<ChartTabs kundliId="k-1" initialView="transit" />);

    expect(currentView()).toHaveTextContent("North Indian");
  });

  it("renders the merged Transit chart with the natal chart and kundli id when the Transit tab is clicked", () => {
    render(<ChartTabs kundliId="k-1" />);

    expect(screen.queryByTestId("mock-transit-chart")).not.toBeInTheDocument();

    openView("transit");
    expect(currentView()).toHaveTextContent("Transit");

    const merged = screen.getByTestId("mock-transit-chart");
    expect(merged).toHaveAttribute("data-kundli-id", "k-1");
    expect(merged).toHaveAttribute("data-natal-kundli", "k-1");
  });

  it("switches to 3D Celestial view and renders ThreeDChartViewer when tab is clicked", () => {
    render(<ChartTabs kundliId="k-1" />);

    openView("threeD");

    expect(currentView()).toHaveTextContent("3D Celestial");
    expect(screen.getByTestId("mock-three-d-viewer")).toBeInTheDocument();
  });

  it("shows a human-readable reason for each aspect's benefic/malefic nature in the Bhava Inspector", () => {
    render(<ChartTabs kundliId="k-1" />);

    // Sun occupies house 1 and casts its 7th aspect onto house 7.
    fireEvent.click(screen.getByTestId("north-house-1"));

    const aspectRow = screen.getByTestId("drishti-1-Sun-7th");
    expect(aspectRow).toHaveTextContent("Sun");
    expect(aspectRow).toHaveTextContent("7th aspect on House 7");
    expect(aspectRow).toHaveTextContent("rules 4th house (Kendra)");
  });
  it("flips the chart arrows with the Cast/Received toggle (BUG-013)", () => {
    render(<ChartTabs kundliId="k-1" />);

    // Sun in house 1 casts its 7th aspect onto house 7: arrow runs 1 -> 7.
    fireEvent.click(screen.getByTestId("north-house-1"));
    expect(screen.getByTestId("north-aspect-arrow-1-7")).toBeInTheDocument();

    // Selecting house 7 (no occupants): nothing is cast...
    fireEvent.click(screen.getByTestId("north-house-7"));
    expect(screen.queryByTestId(/north-aspect-arrow-/)).not.toBeInTheDocument();

    // ...but in Received mode the Sun's aspect arrives: arrow still runs 1 -> 7
    // (into the selected house), not 7 -> 1.
    fireEvent.click(screen.getByTestId("aspect-mode-incoming"));
    expect(screen.getByTestId("north-aspect-arrow-1-7")).toBeInTheDocument();
    expect(screen.queryByTestId("north-aspect-arrow-7-1")).not.toBeInTheDocument();
  });

  it("rotates the North chart so a chosen house becomes the Lagna (Bhava chart)", () => {
    render(<ChartTabs kundliId="k-1" />);

    // Natal: Taurus lagna -> house 1 is labelled sign 2.
    expect(screen.getByTestId("north-house-1")).toHaveTextContent("2");

    fireEvent.change(screen.getByTestId("lagna-house-select"), { target: { value: "7" } });

    // House 7 (Scorpio) is now house 1 -> sign 8; the Sun (natal H1) is now in house 7.
    expect(screen.getByTestId("north-house-1")).toHaveTextContent("8");
    expect(screen.getByTestId("north-house-7")).toHaveTextContent("Su");

    fireEvent.click(screen.getByTestId("lagna-house-select-reset"));
    expect(screen.getByTestId("north-house-1")).toHaveTextContent("2");
    expect(screen.queryByTestId("lagna-house-select-reset")).not.toBeInTheDocument();
  });

  it("clears the selected house when the Lagna rotation changes", () => {
    render(<ChartTabs kundliId="k-1" />);

    fireEvent.click(screen.getByTestId("north-house-1"));
    expect(screen.getByText("Bhava Inspector")).toBeInTheDocument();

    fireEvent.change(screen.getByTestId("lagna-house-select"), { target: { value: "4" } });
    expect(screen.queryByText("Bhava Inspector")).not.toBeInTheDocument();
  });

  it("keeps the rotation when switching to the South Indian chart", () => {
    render(<ChartTabs kundliId="k-1" />);

    fireEvent.change(screen.getByTestId("lagna-house-select"), { target: { value: "7" } });
    openView("south");

    // Scorpio (sign 7) is now house 1 and carries the lagna marker.
    expect(screen.getByTestId("south-house-label-7")).toHaveTextContent("1");
    expect(screen.getAllByTestId("south-lagna-marker")).toHaveLength(1);
  });

  describe("feature flags (TASK-039)", () => {
    it("shows the Navatara tab and its report when available", () => {
      render(<ChartTabs kundliId="k-1" />);
      openMenu();
      expect(screen.getByTestId("chart-tab-navatara")).toHaveTextContent("Navatara");
      expect(screen.getByTestId("chart-tab-navatara")).not.toHaveTextContent("🔒");

      fireEvent.click(screen.getByTestId("chart-tab-navatara"));
      expect(screen.queryByTestId("feature-locked-navatara_report")).not.toBeInTheDocument();
      expect(screen.queryByTestId("feature-disabled-navatara_report")).not.toBeInTheDocument();
      expect(screen.getByTestId("navatara-unavailable")).toBeInTheDocument(); // the report itself rendered
    });

    // every flag-governed tab, by view id -> flag key
    const FLAGGED_TABS: [string, string][] = [
      ["divisional", "divisional_charts"],
      ["transit", "transit_chart"],
      ["navatara", "navatara_report"],
      ["kp", "kp_table"],
      ["threeD", "three_d_chart"],
    ];

    it.each(FLAGGED_TABS)("drops the %s tab when %s is hidden", (view, key) => {
      mockAccess = { [key]: "hidden" };
      render(<ChartTabs kundliId="k-1" />);
      expectViewAbsent(view);
      expect(screen.getByTestId("chart-tab-north")).toBeInTheDocument();
    });

    it.each(FLAGGED_TABS)("keeps the %s tab while %s is pending (no ejection)", (view, key) => {
      mockAccess = { [key]: "pending" };
      render(<ChartTabs kundliId="k-1" />);
      openMenu();
      // The tab stays listed while the flag resolves...
      expect(screen.getByTestId(`chart-tab-${view}`)).toBeInTheDocument();
      // ...and selecting it does not snap back to North Indian.
      fireEvent.click(screen.getByTestId(`chart-tab-${view}`));
      expect(screen.queryByTestId("chart-tab-north")).not.toBeInTheDocument(); // menu closed
      expect(currentView()).not.toHaveTextContent("North Indian");
    });

    it("leaves the core views (North, South, Dasha) ungoverned", () => {
      mockAccess = Object.fromEntries(FLAGGED_TABS.map(([, key]) => [key, "hidden"]));
      render(<ChartTabs kundliId="k-1" />);
      openMenu();
      expect(screen.getByTestId("chart-tab-north")).toBeInTheDocument();
      expect(screen.getByTestId("chart-tab-south")).toBeInTheDocument();
      expect(screen.getByTestId("chart-tab-dasha")).toBeInTheDocument();
      for (const [view] of FLAGGED_TABS) expectViewAbsent(view);
      // Every flagged view is hidden, so the Analysis section disappears entirely.
      expect(screen.queryByTestId("chart-section-analysis")).not.toBeInTheDocument();
    });

    it("marks a locked tab and shows an upgrade prompt instead of its content", () => {
      mockAccess = { kp_table: "locked" };
      render(<ChartTabs kundliId="k-1" />);
      openMenu();
      expect(screen.getByTestId("chart-tab-kp")).toHaveTextContent("KP 🔒");

      fireEvent.click(screen.getByTestId("chart-tab-kp"));
      expect(screen.getByTestId("feature-locked-kp_table")).toHaveTextContent("The KP table is a Premium feature");
      expect(screen.getByRole("link", { name: "See Premium plans" })).toHaveAttribute("href", "/dashboard/upgrade");
    });

    it("keeps a disabled tab but swaps its content for an unavailable notice", () => {
      mockAccess = { three_d_chart: "disabled" };
      render(<ChartTabs kundliId="k-1" />);
      openView("threeD");

      expect(screen.getByTestId("feature-disabled-three_d_chart")).toHaveTextContent("temporarily unavailable");
      expect(screen.queryByTestId("mock-three-d-viewer")).not.toBeInTheDocument();
    });

    it("does not render a blocked view's content (transit)", () => {
      mockAccess = { transit_chart: "disabled" };
      render(<ChartTabs kundliId="k-1" />);
      openView("transit");

      expect(screen.getByTestId("feature-disabled-transit_chart")).toBeInTheDocument();
      expect(screen.queryByTestId("mock-transit-chart")).not.toBeInTheDocument();
    });

    it("only blocks the governed view, not the others", () => {
      mockAccess = { three_d_chart: "disabled" };
      render(<ChartTabs kundliId="k-1" />);
      openView("threeD");
      openView("dasha");

      expect(screen.queryByTestId("feature-disabled-three_d_chart")).not.toBeInTheDocument();
    });

    it("falls back to the North chart if the open tab gets hidden", () => {
      const { rerender } = render(<ChartTabs kundliId="k-1" />);
      openView("navatara");
      expect(screen.queryByTestId("north-house-1")).not.toBeInTheDocument();

      mockAccess = { navatara_report: "hidden" };
      rerender(<ChartTabs kundliId="k-1" />);
      expectViewAbsent("navatara");
      expect(screen.getByTestId("north-house-1")).toBeInTheDocument();
    });
  });
});

// BUG-014: the Divisional tab must look and lay out like the North Indian tab.
describe("ChartTabs divisional layout (BUG-014)", () => {
  beforeEach(() => {
    mockAccess = {};
  });

  const SIZE_CLASSES = ["w-full", "max-w-[540px]", "shrink-0", "aspect-square"];

  it("picks the divisional chart from a dropdown instead of fifteen tabs", () => {
    render(<ChartTabs kundliId="k-1" />);
    openView("divisional");

    const select = screen.getByTestId("divisional-chart-select");
    expect(select).toHaveValue("D9");
    expect(screen.getAllByRole("option").filter((o) => /^D\d+ /.test(o.textContent ?? ""))).toHaveLength(15);

    fireEvent.change(select, { target: { value: "D10" } });
    expect(select).toHaveValue("D10");
    expect(screen.getByRole("heading", { name: "D10 Dasamsa" })).toBeInTheDocument();
  });

  it("puts the Expand button in a toolbar row above the chart, not on top of it", () => {
    render(<ChartTabs kundliId="k-1" />);
    openView("divisional");

    const button = screen.getByTestId("expand-divisional-chart-button");
    const frame = screen.getByTestId("divisional-chart-frame");

    expect(button).not.toHaveClass("absolute");
    expect(frame).not.toContainElement(button);
    expect(
      button.compareDocumentPosition(frame) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // same toolbar row classes as the North/South tab
    expect(button.parentElement).toHaveClass("flex", "w-full", "flex-wrap", "items-center", "justify-between", "pb-4");
  });

  it("gives the divisional chart the same footprint as the North Indian chart", () => {
    const { container, unmount } = render(<ChartTabs kundliId="k-1" />);
    const northFrame = container.querySelector(".max-w-\\[540px\\]") as HTMLElement;
    for (const cls of SIZE_CLASSES) expect(northFrame).toHaveClass(cls);
    unmount();

    render(<ChartTabs kundliId="k-1" />);
    openView("divisional");
    const frame = screen.getByTestId("divisional-chart-frame");
    for (const cls of SIZE_CLASSES) expect(frame).toHaveClass(cls);

    // The classes above are identical between tabs yet the divisional card
    // still collapsed to the SVG's intrinsic 300px in the browser: GlassCard's
    // inner wrapper is a flex item under an items-center card, so it
    // shrink-wraps, and `fr` grid tracks clamp to min-content. Both real
    // causes are guarded here (regression guard for the follow-up to BUG-014).
    for (const el of [northFrame, frame]) {
      // GlassCard's content wrapper must fill the card, not shrink-wrap.
      expect(el.parentElement).toHaveClass("w-full", "relative", "z-10");
      // `fr` tracks need minmax(0, …) so a narrow toolbar can't collapse the
      // chart column to the SVG's intrinsic width.
      const grid = el.closest('[class*="grid-cols-"]');
      expect(grid).toHaveClass("lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]");
    }
  });

  it("still opens the expanded modal from the toolbar button", () => {
    render(<ChartTabs kundliId="k-1" />);
    openView("divisional");

    fireEvent.click(screen.getByTestId("expand-divisional-chart-button"));
    expect(screen.getByTestId("close-expanded-chart")).toBeInTheDocument();
  });
});

// The chart page registers its views and settings with the command palette.
describe("ChartTabs palette commands", () => {
  beforeEach(() => {
    mockAccess = {};
    window.localStorage.setItem("cwa:astrology-system", "parashari");
  });

  function OpenButton() {
    const { setOpen } = useCommandPaletteOpen();
    return <button type="button" data-testid="open-palette" onClick={() => setOpen(true)} />;
  }

  function renderWithPalette() {
    render(
      <CommandProvider>
        <OpenButton />
        <CommandPalette />
        <ChartTabs kundliId="k-1" />
      </CommandProvider>,
    );
    fireEvent.click(screen.getByTestId("open-palette"));
  }

  const search = (text: string) =>
    fireEvent.change(screen.getByTestId("command-palette-input"), { target: { value: text } });
  const choose = () => fireEvent.keyDown(screen.getByTestId("command-palette-input"), { key: "Enter" });

  it("lists the views and marks the open one, without flooding the list with the 15 vargas", () => {
    renderWithPalette();
    expect(screen.getByTestId("command-chart:view:kp")).toBeInTheDocument();
    expect(within(screen.getByTestId("command-chart:view:north")).getByText("Current")).toBeInTheDocument();
    expect(screen.queryByTestId("command-chart:varga:D10")).not.toBeInTheDocument();
  });

  it("switches the view from the palette", () => {
    renderWithPalette();
    search("kp");
    choose();
    expect(screen.getByTestId("chart-view-current")).toHaveTextContent("KP");
    expect(screen.queryByRole("dialog", { name: "Command palette" })).not.toBeInTheDocument();
  });

  it("jumps straight to a divisional chart by name", () => {
    renderWithPalette();
    search("dasamsa");
    choose();
    expect(screen.getByTestId("chart-view-current")).toHaveTextContent("Divisional");
    expect(screen.getByTestId("divisional-chart-select")).toHaveValue("D10");
  });

  it("changes the house system and astrology system", () => {
    renderWithPalette();
    search("whole sign");
    choose();
    expect(screen.getByTestId("house-system-select")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("open-palette"));
    search("jaimini");
    choose();
    expect(screen.getByTestId("astrology-system-jaimini")).toHaveAttribute("aria-selected", "true");
  });

  it("offers no divisional charts when that feature is hidden", () => {
    mockAccess = { divisional_charts: "hidden" };
    renderWithPalette();
    search("navamsa");
    expect(screen.getByTestId("command-palette-empty")).toBeInTheDocument();
  });

  it("takes its commands away when the chart page unmounts", () => {
    const { unmount } = render(
      <CommandProvider>
        <OpenButton />
        <CommandPalette />
        <ChartTabs kundliId="k-1" />
      </CommandProvider>,
    );
    unmount();
    render(
      <CommandProvider>
        <OpenButton />
        <CommandPalette />
      </CommandProvider>,
    );
    fireEvent.click(screen.getByTestId("open-palette"));
    expect(screen.queryByTestId("command-chart:view:kp")).not.toBeInTheDocument();
  });
});
