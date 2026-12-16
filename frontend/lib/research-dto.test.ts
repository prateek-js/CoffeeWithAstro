import { toResearchDetailItem, toResearchListItem } from "./research-dto";

const row = {
  id: "public-1",
  kundliId: "private-kundli",
  birthYear: 1990,
  birthDate: "1990-05-15T06:30:00Z",
  birthTime: "06:30",
  placeCity: "Mumbai, India",
  ascSignIndex: 0,
  moonSignIndex: 1,
  moonNakshatraIndex: 3,
  birthMahadashaLord: "Moon",
  publishedAt: new Date("2026-12-16T00:00:00Z"),
  latitude: 19.076,
  longitude: 72.8777,
  planets: [{
    name: "Moon", signIndex: 1, house: 2, nakshatraIndex: 3, pada: 2,
    retrograde: false, longitude: 45.123456, ownerId: "private-owner",
  }],
  kundli: { userId: "owner-1", name: "Private person", email: "private@example.test" },
};

describe("research DTO projection", () => {
  it("returns only reduced public list fields and mines ownership as a boolean", () => {
    expect(toResearchListItem(row, "owner-1")).toEqual({
      id: "public-1",
      label: expect.stringMatching(/^Chart /),
      birthYear: 1990,
      placeCity: "Mumbai, India",
      ascSignIndex: 0,
      moonSignIndex: 1,
      moonNakshatraIndex: 3,
      birthMahadashaLord: "Moon",
      mine: true,
    });
    expect(toResearchListItem(row, "viewer-2").mine).toBe(false);
  });

  it("adds only allow-listed reduced planets to detail and strips nested secrets", () => {
    const detail = toResearchDetailItem(row, "viewer-2");
    expect(detail.planets).toEqual([{
      name: "Moon", signIndex: 1, house: 2, nakshatraIndex: 3, pada: 2, retrograde: false,
    }]);
    const serialized = JSON.stringify(detail);
    for (const secret of [
      "private-kundli", "private-owner", "owner-1", "Private person", "private@example.test",
      "1990-05-15T06:30", "19.076", "72.8777", "45.123456", "2026-12-16",
    ]) {
      expect(serialized).not.toContain(secret);
    }
  });

  it("rejects invalid stored planet payloads instead of exposing raw JSON or partial data", () => {
    expect(() => toResearchDetailItem({
      ...row,
      planets: [{ name: "Moon", signIndex: 1, house: 2, nakshatraIndex: 3, pada: 5, retrograde: false }],
    }, "viewer-2")).toThrow("Invalid public chart planets");
  });
});
