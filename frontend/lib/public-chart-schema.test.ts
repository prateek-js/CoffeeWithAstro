import { readFileSync } from "node:fs";

const schema = readFileSync(new URL("../prisma/schema.prisma", import.meta.url), "utf8");

function model(name: string): string {
  const match = schema.match(new RegExp(`model ${name} \\{([\\s\\S]*?)\\n\\}`));
  if (!match) throw new Error(`Missing Prisma model ${name}`);
  return match[1];
}

describe("public chart persistence boundary", () => {
  it("stores one reduced snapshot per kundli and cascades deletion", () => {
    const snapshot = model("PublicChart");
    expect(snapshot).toMatch(/kundliId\s+String\s+@unique/);
    expect(snapshot).toMatch(/kundli\s+Kundli\s+@relation\([^)]*onDelete:\s*Cascade[^)]*\)/);
    expect(model("Kundli")).toMatch(/publicChart\s+PublicChart\?/);
  });

  it("keeps a persisted publication generation on every private kundli", () => {
    expect(model("Kundli")).toMatch(/publicationGeneration\s+Int\s+@default\(0\)/);
  });

  it("supports idempotent Moment saves without blocking unrelated null operation keys", () => {
    expect(model("Kundli")).toMatch(/momentOperationKey\s+String\?/);
    expect(model("Kundli")).toContain("@@unique([userId, momentOperationKey])");
  });

  it("has no exact birth inputs, coordinates or dated dasha tree", () => {
    const snapshot = model("PublicChart");
    expect(snapshot).toMatch(/birthYear\s+Int/);
    expect(snapshot).toMatch(/birthMahadashaLord\s+String/);
    for (const forbidden of [
      "birthDate", "birthTime", "dateOfBirth", "timeOfBirth", "latitude", "longitude",
      "dashaSummary", "dashaTree", "ownerId", "name", "placeOfBirth",
    ]) {
      expect(snapshot).not.toMatch(new RegExp(`^\\s*${forbidden}\\s`, "m"));
    }
  });

  it("indexes every filter and placement keys for contained matching", () => {
    const snapshot = model("PublicChart");
    for (const index of [
      "@@index([ascSignIndex])",
      "@@index([moonSignIndex])",
      "@@index([moonNakshatraIndex])",
      "@@index([birthMahadashaLord])",
      "@@index([placementKeys], type: Gin)",
    ]) {
      expect(snapshot).toContain(index);
    }
  });

  it("keeps events independent from account/kundli relations", () => {
    expect(model("PublicChartEvent")).not.toContain("@relation");
    expect(model("PublicChartEvent")).toMatch(/captionVersion\s+Int\?/);
  });

  it("indexes per-viewer daily quota accounting", () => {
    expect(model("ResearchViewLog")).toContain("@@index([userId, createdAt])");
    expect(model("ResearchViewLog")).not.toContain("@relation");
  });
});
