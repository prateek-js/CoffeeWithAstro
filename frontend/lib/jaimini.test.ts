import { JAIMINI_FIXTURE, fixturePlanet } from "@/components/chart/jaimini/jaimini.fixture";
import {
  SIGN_SYMBOLS,
  bodiesBySign,
  charaDashaToTree,
  jaiminiBodyLabel,
  jaiminiDisplayPlanets,
  karakaBadgeClass,
} from "@/lib/jaimini";

const PLANETS = [
  fixturePlanet("Sun", 1, "Taurus", 25.5, { chara_karaka: "Atmakaraka", house_number: 9 }),
  fixturePlanet("Moon", 4, "Leo", 18.25),
  fixturePlanet("Mars", 9, "Capricorn", 7.75),
  fixturePlanet("Uranus", 3, "Cancer", 1),
  fixturePlanet("Ascendant", 1, "Taurus", 10),
];

describe("jaiminiDisplayPlanets", () => {
  const display = jaiminiDisplayPlanets(PLANETS, JAIMINI_FIXTURE);

  it("keeps only the nine Jaimini grahas (no outer planets, no Ascendant)", () => {
    expect(display.map((p) => p.name)).toEqual(["Sun", "Moon", "Mars"]);
  });

  it("sets every karaka role, replacing the API's AK/AmK-only field", () => {
    expect(display.map((p) => p.chara_karaka)).toEqual([
      "Atmakaraka",
      "Amatyakaraka",
      "Bhratrikaraka",
    ]);
  });

  it("counts whole-sign houses from the Jaimini Lagna", () => {
    // Lagna Taurus (1): Taurus 1st, Leo 4th, Capricorn 9th.
    expect(display.map((p) => p.house_number)).toEqual([1, 4, 9]);
  });

  it("clears a stale karaka on a planet that is not a Jaimini karaka", () => {
    const stale = [fixturePlanet("Venus", 2, "Gemini", 3, { chara_karaka: "Amatyakaraka" })];
    expect(jaiminiDisplayPlanets(stale, JAIMINI_FIXTURE)[0].chara_karaka).toBeNull();
  });
});

describe("bodiesBySign", () => {
  it("groups grahas by sign and includes the Lagna", () => {
    const grouped = bodiesBySign(JAIMINI_FIXTURE);
    expect(grouped.get(1)).toEqual(["Lagna", "Sun"]);
    expect(grouped.get(4)).toEqual(["Moon"]);
    expect(grouped.get(9)).toEqual(["Mars"]);
    expect(grouped.get(0)).toBeUndefined();
  });
});

describe("charaDashaToTree", () => {
  it("uses the sign as the lord and keeps dates and sub-periods", () => {
    const tree = charaDashaToTree(JAIMINI_FIXTURE.chara_dasha);
    expect(tree.dashas).toHaveLength(2);
    expect(tree.dashas[0]).toMatchObject({
      lord: "Taurus",
      start_date: "1990-01-01",
      end_date: "1998-01-01",
    });
    expect(tree.dashas[0].antardashas?.map((a) => a.lord)).toEqual(["Aries", "Taurus"]);
  });
});

describe("labels and styling", () => {
  it("calls the Ascendant the Lagna", () => {
    expect(jaiminiBodyLabel("Ascendant")).toBe("Lagna");
    expect(jaiminiBodyLabel("Sun")).toBe("Sun");
  });

  it("has a text-presentation glyph for every sign", () => {
    expect(Object.keys(SIGN_SYMBOLS)).toHaveLength(12);
    expect(SIGN_SYMBOLS.Aries).toBe("♈︎");
  });

  it("styles AK and AmK distinctly from the other roles", () => {
    expect(karakaBadgeClass("Atmakaraka")).toContain("warning");
    expect(karakaBadgeClass("Amatyakaraka")).toContain("accent");
    expect(karakaBadgeClass("Darakaraka")).toContain("primary");
  });
});

describe("charaDashaToTree second cycle", () => {
  it("labels second-cycle Mahadashas so repeated signs are distinguishable", () => {
    const [first] = JAIMINI_FIXTURE.chara_dasha.dashas;
    const tree = charaDashaToTree({
      direction: "reverse",
      dashas: [first, { ...first, cycle: 2, start_date: "2040-01-01", end_date: "2044-01-01" }],
    });
    expect(tree.dashas[0].note).toBeUndefined();
    expect(tree.dashas[1].note).toBe("Cycle 2");
  });
});
