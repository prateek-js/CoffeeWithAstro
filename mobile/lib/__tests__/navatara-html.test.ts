import { buildNavataraReportHtml, escapeHtml } from "../navatara-html";
import { buildNavataraReportData, type NavataraReportData } from "../navatara-chart";
import type { DashaNode, RawChartPlanet } from "@/types/chart";

function planet(name: string, nakshatraIndex: number): RawChartPlanet {
  return {
    planet_id: 0,
    name,
    longitude: 0,
    sign_index: 0,
    sign_name: "Aries",
    degree_in_sign: 0,
    nakshatra_index: nakshatraIndex,
    nakshatra_name: "x",
    pada: 1,
    retrograde: false,
    speed: 1,
  };
}

const marsDasha: DashaNode[] = [
  {
    lord: "Mars",
    start_date: "1990-01-01",
    end_date: "2100-01-01",
    antardashas: [{ lord: "Mercury", start_date: "1990-01-01", end_date: "2100-01-01" }],
  },
];
const NOW = new Date("2026-10-06T00:00:00Z");
const natal = (dashas: DashaNode[]) => ({ planets: [planet("Moon", 7)], dashas: { dashas } }); // Pushya

function report(dashas: DashaNode[], transits: RawChartPlanet[] | null): NavataraReportData {
  return buildNavataraReportData(natal(dashas), transits ? { transit_planets: transits } : null, NOW)!;
}

const opts = { kundliName: "Asha Sharma", generatedOn: "October 6, 2026" };

describe("escapeHtml", () => {
  it("escapes the five HTML-significant characters", () => {
    expect(escapeHtml(`<a href="x">Tom & 'Jerry'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;",
    );
  });
});

describe("buildNavataraReportHtml", () => {
  // Saturn in Chitra (Tara 7), Moon in Ashlesha (Tara 2), Jupiter in Ashlesha, Venus in Purva Bhadrapada (Tara 9).
  const full = () =>
    buildNavataraReportHtml(
      report(marsDasha, [planet("Saturn", 13), planet("Moon", 8), planet("Jupiter", 8), planet("Venus", 24)]),
      opts,
    );

  it("produces a complete HTML document with header details", () => {
    const html = full();
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain("<title>Navatara Chakra Report</title>");
    expect(html).toContain("Asha Sharma · Generated October 6, 2026");
    expect(html).toContain("Pushya (Saturn)");
    expect(html).toContain("Mars / Mercury");
    expect(html).toContain("Ashlesha (2nd Tara)");
    expect(html).toContain("Sampat - 2nd Tara (Cycle 1): Favorable for Wealth &amp; Prosperity");
    expect(html).toContain("Overall: Critical");
  });

  it("includes warnings, highlights and recommendations", () => {
    const html = full();
    expect(html).toContain("Critical · Naidhana (Tara 7)");
    expect(html).toContain("Dasha Alert: Mars (Mahadasha) rules your 7th Tara (Naidhana)");
    expect(html).toContain("Transit Alert: Saturn is active in your 7th Tara (Naidhana)");
    expect(html).toContain("Saturn · Janma Paryaya"); // transit warnings show the cycle...
    expect(html).not.toContain("Mahadasha: Mars · "); // ...Dasha warnings do not
    expect(html).toContain("Favorable windows");
    expect(html).toContain("Peak");
    expect(html).toContain("Go ahead");
    expect(html).toContain("Major contract signings");
  });

  it("renders all nine Tara rows with active chips", () => {
    const html = full();
    for (const name of ["Janma", "Sampat", "Vipat", "Kshema", "Pratyak", "Sadhaka", "Naidhana", "Mitra", "Parama Mitra"]) {
      expect(html).toContain(name);
    }
    expect(html).toContain('<span class="chip">MD: Mars</span>');
    expect(html).toContain('<span class="chip">♄ Saturn</span>');
    expect(html).toContain('<td class="active">');
    expect(html).toContain("Cycle 3 (Endings)");
  });

  it("escapes user-supplied text", () => {
    const html = buildNavataraReportHtml(report(marsDasha, null), {
      kundliName: `<img src=x onerror=alert(1)>`,
      generatedOn: "today",
    });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
  });

  it("falls back to the base table with notes when Dasha and transits are missing", () => {
    const html = buildNavataraReportHtml(report([], null), opts);
    expect(html).toContain("Dasha data is unavailable");
    expect(html).toContain("Live transit data is unavailable");
    expect(html).toContain("Unavailable");
    expect(html).not.toContain("Active warnings");
    expect(html).not.toContain("No Vipat, Pratyak or Naidhana activation");
    expect(html).toContain("Nothing to hold off on based on the data available.");
    expect(html).toContain("No benefic Tara is active");
    expect(html).toContain("Uttara Bhadrapada"); // matrix still rendered
  });

  it("reports a loading state when told transits are loading", () => {
    const html = buildNavataraReportHtml(report(marsDasha, null), { ...opts, transitStatus: "loading" });
    expect(html).toContain("Loading today&#39;s transits…");
    expect(html).toContain("Transit Moon</div><div><strong>Loading…");
  });

  it("confirms when nothing is active, and omits the kundli name when absent", () => {
    const quiet = report([{ lord: "Mercury", start_date: "1990-01-01", end_date: "2100-01-01" }], [planet("Jupiter", 8)]);
    const html = buildNavataraReportHtml(quiet, { generatedOn: "today" });
    expect(html).toContain("No Vipat, Pratyak or Naidhana activation found");
    expect(html).toContain("Overall: Clear");
    expect(html).toContain("No inauspicious Tara is active.");
    expect(html).toContain("<p class=\"muted\">Generated today</p>");
  });

  it("renders Janma cautions", () => {
    const html = buildNavataraReportHtml(report([], [planet("Moon", 7)]), opts);
    expect(html).toContain("The transiting Moon is in your 1st Tara (Janma)");
    expect(html).toContain("Overall: Caution");
  });

  it("includes the disclaimer", () => {
    expect(full()).toContain("Never delay urgent medical care");
  });
});
