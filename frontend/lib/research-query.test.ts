import { parseResearchQuery } from "./research-query";

function query(value: string) {
  return parseResearchQuery(new URLSearchParams(value));
}

describe("parseResearchQuery", () => {
  it("defaults to twenty records with no filters", () => {
    expect(query("")).toEqual({ filters: {}, limit: 20 });
  });

  it("accepts every supported filter together, including repeatable placements", () => {
    expect(query("ascSign=0&moonSign=1&moonNakshatra=26&dashaLord=Saturn&placement=Saturn:sign:6&placement=Moon:house:2&limit=20&cursor=public-1")).toEqual({
      filters: {
        ascSign: 0,
        moonSign: 1,
        moonNakshatra: 26,
        dashaLord: "Saturn",
        placements: [{ planet: "Saturn", sign: 6 }, { planet: "Moon", house: 2 }],
      },
      limit: 20,
      cursor: "public-1",
    });
  });

  it.each([
    ["limit=100000", 50],
    ["limit=0", 1],
    ["limit=-10", 1],
    ["limit=1", 1],
  ])("clamps numeric limits safely: %s", (input, limit) => {
    expect(query(input)).toMatchObject({ limit });
  });

  it.each([
    "ascSign=12", "ascSign=-1", "ascSign=first", "ascSign=",
    "moonSign=99", "moonNakshatra=27", "dashaLord=Pluto",
    "placement=Pluto:sign:1", "placement=Saturn:sign:12", "placement=Moon:house:0",
    "placement=Moon:degree:1", "placement=Moon-house-1", "placement=Sun:sign:not-a-number",
    "limit=NaN", "limit=1.5", "limit=", "cursor=bad%20cursor", "cursor=",
  ])("rejects malformed or out-of-range input: %s", (input) => {
    expect(query(input)).toHaveProperty("error");
  });
});
