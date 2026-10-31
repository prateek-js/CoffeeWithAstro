/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";

import { CommandPalette } from "@/components/command/CommandPalette";
import { CommandProvider, useCommandPaletteOpen } from "@/components/command/CommandProvider";

import { FamilyCharts } from "@/components/family/FamilyCharts";
import type { FamilyKundli } from "@/components/family/FamilyChartCard";
import { FAMILY_STORAGE_KEY } from "@/lib/family-charts";
import type { ChartData, ChartPlanet, RawChartPlanet } from "@/types/chart";

const SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];

function raw(name: string, signIndex: number, id: number): RawChartPlanet {
  return {
    planet_id: id,
    name,
    longitude: signIndex * 30 + 5,
    sign_index: signIndex,
    sign_name: SIGNS[signIndex],
    degree_in_sign: 5,
    nakshatra_index: 0,
    nakshatra_name: "Ashwini",
    pada: 1,
    retrograde: false,
    speed: 1,
  };
}

// Each member gets a distinct Lagna (D1) and Navamsa Lagna so a card's chart can be told apart.
function chartFor(lagna: number, navamsaLagna: number): ChartData {
  return {
    kundli_id: "x",
    planets: [
      { ...raw("Ascendant", lagna, -1), house_number: 1 },
      { ...raw("Moon", lagna, 1), house_number: 1 },
      { ...raw("Sun", lagna, 0), house_number: 1 },
    ] as ChartPlanet[],
    divisional_charts: {
      D9: [raw("Ascendant", navamsaLagna, -1), raw("Moon", navamsaLagna, 1), raw("Sun", navamsaLagna, 0)],
    },
  } as unknown as ChartData;
}

const CHARTS: Record<string, { chart: ChartData | null; loading?: boolean; error?: string | null }> = {
  a: { chart: chartFor(0, 4) },
  b: { chart: chartFor(1, 5) },
  c: { chart: chartFor(2, 6) },
  d: { chart: chartFor(3, 7) },
  e: { chart: chartFor(4, 8) },
};

jest.mock("@/hooks/useChart", () => ({
  useChart: (id: string) => ({
    chart: CHARTS[id]?.chart ?? null,
    loading: CHARTS[id]?.loading ?? false,
    error: CHARTS[id]?.error ?? null,
    houseSystem: "P",
    setHouseSystem: jest.fn(),
  }),
}));

const kundli = (id: string, name: string): FamilyKundli => ({
  id,
  name,
  dateOfBirth: "1990-03-04T00:00:00.000Z",
  timeOfBirth: "06:30",
  placeOfBirth: "Pune",
});

const FIVE = [kundli("a", "Asha"), kundli("b", "Bharat"), kundli("c", "Chitra"), kundli("d", "Dev"), kundli("e", "Esha")];

const cards = () => screen.getAllByTestId(/^family-card-/).map((el) => el.getAttribute("data-testid"));
const select = (id: string) => screen.getByTestId(`family-varga-${id}`) as HTMLSelectElement;
const shared = () => screen.getByTestId("family-shared-varga") as HTMLSelectElement;
// Members live in a dropdown checklist: open it before touching an entry.
function openMembers() {
  if (!screen.queryByRole("menu")) fireEvent.click(screen.getByTestId("family-members-button"));
}

beforeEach(() => {
  window.localStorage.clear();
  CHARTS.a = { chart: chartFor(0, 4) };
});

describe("FamilyCharts", () => {
  it("opens with the active chart first and at most four members", () => {
    render(<FamilyCharts kundlis={FIVE} activeId="c" />);
    expect(cards()).toEqual(["family-card-c", "family-card-a", "family-card-b", "family-card-d"]);
    expect(screen.getByTestId("family-count")).toHaveTextContent("4 of 4");
  });

  it("blocks a fifth member until one is removed, then adds it", () => {
    render(<FamilyCharts kundlis={FIVE} activeId={null} />);
    openMembers();
    expect(screen.getByTestId("family-member-e")).toBeDisabled();
    expect(screen.getByTestId("family-member-a")).toHaveAttribute("aria-checked", "true");

    fireEvent.click(screen.getByTestId("family-remove-b"));
    expect(cards()).toEqual(["family-card-a", "family-card-c", "family-card-d"]);
    expect(screen.getByTestId("family-member-b")).toHaveAttribute("aria-checked", "false");

    fireEvent.click(screen.getByTestId("family-member-e"));
    expect(cards()).toEqual(["family-card-a", "family-card-c", "family-card-d", "family-card-e"]);
  });

  it("remembers the selection in this browser", () => {
    const { unmount } = render(<FamilyCharts kundlis={FIVE} activeId={null} />);
    fireEvent.click(screen.getByTestId("family-remove-a"));
    fireEvent.click(screen.getByTestId("family-remove-b"));
    expect(JSON.parse(window.localStorage.getItem(FAMILY_STORAGE_KEY) ?? "null")).toEqual(["c", "d"]);
    unmount();

    render(<FamilyCharts kundlis={FIVE} activeId={null} />);
    expect(cards()).toEqual(["family-card-c", "family-card-d"]);
  });

  it("shows the empty state once everyone is removed", () => {
    render(<FamilyCharts kundlis={[kundli("a", "Asha")]} activeId="a" />);
    fireEvent.click(screen.getByTestId("family-remove-a"));
    expect(screen.getByTestId("family-empty")).toHaveTextContent("Pick up to 4 saved charts");
  });

  it("starts every card on D1 and switches them all from the shared select", () => {
    render(<FamilyCharts kundlis={FIVE} activeId={null} />);
    for (const id of ["a", "b", "c", "d"]) expect(select(id).value).toBe("D1");
    expect(shared().value).toBe("D1");

    fireEvent.change(shared(), { target: { value: "D9" } });
    for (const id of ["a", "b", "c", "d"]) expect(select(id).value).toBe("D9");
    expect(shared().value).toBe("D9");
  });

  it("lets one member go to a different varga and shows the mix", () => {
    render(<FamilyCharts kundlis={FIVE} activeId={null} />);
    fireEvent.change(select("b"), { target: { value: "D10" } });

    expect(select("a").value).toBe("D1");
    expect(select("b").value).toBe("D10");
    expect(shared().value).toBe("mixed");
    expect(within(shared()).getByRole("option", { name: "Mixed" })).toBeDisabled();

    fireEvent.change(shared(), { target: { value: "D1" } });
    expect(select("b").value).toBe("D1");
    expect(shared().value).toBe("D1");
    expect(within(shared()).queryByRole("option", { name: "Mixed" })).toBeNull();
  });

  it("offers the varga a new member joins with: the last shared choice", () => {
    render(<FamilyCharts kundlis={FIVE} activeId={null} />);
    fireEvent.change(shared(), { target: { value: "D9" } });
    fireEvent.click(screen.getByTestId("family-remove-d"));
    openMembers();
    fireEvent.click(screen.getByTestId("family-member-e"));
    expect(select("e").value).toBe("D9");
  });

  it("shows each member's Lagna for the selected varga", () => {
    render(<FamilyCharts kundlis={FIVE} activeId={null} />);
    expect(screen.getByTestId("family-signs-a")).toHaveTextContent(/Lagna\s*Aries/);
    expect(screen.getByTestId("family-signs-b")).toHaveTextContent(/Lagna\s*Taurus/);

    fireEvent.change(shared(), { target: { value: "D9" } });
    expect(screen.getByTestId("family-signs-a")).toHaveTextContent(/Lagna\s*Leo/);
    expect(screen.getByTestId("family-signs-b")).toHaveTextContent(/Lagna\s*Virgo/);
  });

  it("says so when a varga is missing for a member, and disables Analyse", () => {
    render(<FamilyCharts kundlis={FIVE} activeId={null} />);
    fireEvent.change(select("a"), { target: { value: "D60" } });
    expect(screen.getByTestId("family-chart-a")).toHaveTextContent("D60 Shashtiamsa is not available");
    expect(screen.getByTestId("family-analyse-a")).toBeDisabled();
  });

  it("shows a per-card loading and error state without blocking the others", () => {
    CHARTS.a = { chart: null, loading: true };
    CHARTS.b = { chart: null, error: "Failed to load chart. Please try again." };
    render(<FamilyCharts kundlis={FIVE} activeId={null} />);
    expect(screen.getByTestId("family-chart-b")).toHaveTextContent("Failed to load chart");
    expect(screen.getByTestId("family-signs-c")).toBeInTheDocument();
    CHARTS.b = { chart: chartFor(1, 5) };
  });

  it("switches the chart style for every card", () => {
    render(<FamilyCharts kundlis={FIVE} activeId={null} />);
    const before = screen.getByTestId("family-chart-a").innerHTML;
    fireEvent.click(screen.getByTestId("family-style-south"));
    expect(screen.getByTestId("family-chart-a").innerHTML).not.toBe(before);
    expect(screen.getByTestId("family-style-south")).toHaveAttribute("aria-selected", "true");
  });

  it("opens an analysis view for one member: planets table for D1, placements table for a varga", () => {
    render(<FamilyCharts kundlis={FIVE} activeId={null} />);
    fireEvent.click(screen.getByTestId("family-analyse-a"));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAccessibleName("Asha — D1 Rasi");
    expect(within(dialog).getByTestId("planet-row-Moon")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("close-expanded-chart"));
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.change(select("a"), { target: { value: "D9" } });
    fireEvent.click(screen.getByTestId("family-analyse-a"));
    const d9Dialog = screen.getByRole("dialog");
    expect(d9Dialog).toHaveAccessibleName("Asha — D9 Navamsa");
    expect(within(d9Dialog).getByTestId("varga-row-Moon")).toHaveTextContent("Leo");
    expect(within(d9Dialog).queryByTestId("planet-row-Moon")).toBeNull();
  });

  it("links each card to the full chart", () => {
    render(<FamilyCharts kundlis={FIVE} activeId={null} />);
    const link = within(screen.getByTestId("family-card-a")).getByRole("link", { name: "Full chart" });
    expect(link).toHaveAttribute("href", "/dashboard/kundlis/a/chart");
  });
});

describe("FamilyCharts toolbar", () => {
  it("keeps the members out of view until the dropdown is opened", () => {
    render(<FamilyCharts kundlis={FIVE} activeId={null} />);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.queryByTestId("family-member-a")).toBeNull();
    expect(screen.getByTestId("family-toolbar")).toHaveClass("sticky");
  });

  it("stays open while ticking several members, and closes with Escape or an outside click", () => {
    render(<FamilyCharts kundlis={FIVE} activeId={null} />);
    openMembers();
    fireEvent.click(screen.getByTestId("family-member-a"));
    fireEvent.click(screen.getByTestId("family-member-b"));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(cards()).toEqual(["family-card-c", "family-card-d"]);

    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByTestId("family-members-button")).toHaveFocus();

    openMembers();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("moves between members with the arrow keys, skipping the ones blocked by the limit", () => {
    render(<FamilyCharts kundlis={FIVE} activeId={null} />);
    openMembers();
    expect(screen.getByTestId("family-member-a")).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "ArrowUp" });
    expect(screen.getByTestId("family-member-d")).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "ArrowDown" });
    expect(screen.getByTestId("family-member-a")).toHaveFocus();
  });

  it("links to adding a chart from the dropdown", () => {
    render(<FamilyCharts kundlis={FIVE} activeId={null} />);
    openMembers();
    expect(within(screen.getByRole("menu")).getByRole("link", { name: "+ Add a chart" })).toHaveAttribute(
      "href",
      "/dashboard/kundlis/new",
    );
  });
});

describe("FamilyCharts palette commands", () => {
  function OpenButton() {
    const { setOpen } = useCommandPaletteOpen();
    return <button type="button" data-testid="open-palette" onClick={() => setOpen(true)} />;
  }

  function renderWithPalette() {
    render(
      <CommandProvider>
        <OpenButton />
        <CommandPalette />
        <FamilyCharts kundlis={FIVE} activeId={null} />
      </CommandProvider>,
    );
    fireEvent.click(screen.getByTestId("open-palette"));
  }
  const search = (text: string) =>
    fireEvent.change(screen.getByTestId("command-palette-input"), { target: { value: text } });
  const choose = () => fireEvent.keyDown(screen.getByTestId("command-palette-input"), { key: "Enter" });

  it("removes and adds members by name, and hides add-commands once the limit is reached", () => {
    renderWithPalette();
    expect(screen.queryByTestId("command-family:member:e")).toBeNull();
    search("remove bharat");
    choose();
    expect(cards()).toEqual(["family-card-a", "family-card-c", "family-card-d"]);

    fireEvent.click(screen.getByTestId("open-palette"));
    search("add esha");
    choose();
    expect(cards()).toEqual(["family-card-a", "family-card-c", "family-card-d", "family-card-e"]);
  });

  it("switches everyone to a divisional chart by name, without listing all 15 up front", () => {
    renderWithPalette();
    expect(screen.queryByTestId("command-family:varga:D10")).toBeNull();
    search("dasamsa");
    choose();
    for (const id of ["a", "b", "c", "d"]) expect(select(id).value).toBe("D10");
    expect(shared().value).toBe("D10");
  });

  it("switches the chart style", () => {
    renderWithPalette();
    search("south");
    choose();
    expect(screen.getByTestId("family-style-south")).toHaveAttribute("aria-selected", "true");
  });
});
