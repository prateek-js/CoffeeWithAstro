import { NextRequest } from "next/server";

jest.mock("@/lib/research-access", () => ({ resolveResearchAccess: jest.fn() }));
jest.mock("@/lib/research-quota", () => ({
  consumeResearchView: jest.fn(),
  RESEARCH_DAILY_LIST_CAP: 300,
  RESEARCH_DAILY_DETAIL_CAP: 200,
}));
jest.mock("@/lib/prisma", () => ({
  prisma: { publicChart: { findMany: jest.fn() } },
}));

import { resolveResearchAccess } from "@/lib/research-access";
import { consumeResearchView } from "@/lib/research-quota";
import { prisma } from "@/lib/prisma";
import * as route from "./route";

const access = resolveResearchAccess as jest.Mock;
const quota = consumeResearchView as jest.Mock;
const findMany = prisma.publicChart.findMany as jest.Mock;
const record = {
  id: "public-1", kundliId: "private-kundli", birthYear: 1990, birthDate: "1990-01-01",
  placeCity: "Mumbai, India", ascSignIndex: 0, moonSignIndex: 1, moonNakshatraIndex: 3,
  birthMahadashaLord: "Moon", placementKeys: ["Moon:sign:1", "Moon:house:2"],
  kundli: { userId: "private-owner", name: "Private person" },
};

describe("GET /api/research/charts", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    access.mockResolvedValue({ ok: true, userId: "viewer-1", role: "USER" });
    quota.mockResolvedValue("ok");
    findMany.mockResolvedValue([record]);
  });

  it("returns no data or database access when the caller is denied", async () => {
    access.mockResolvedValue({ ok: false, status: 401, reason: "unauthorized" });
    const response = await route.GET(new NextRequest("http://localhost/api/research/charts"));
    expect(response.status).toBe(401);
    expect(findMany).not.toHaveBeenCalled();
    expect(quota).not.toHaveBeenCalled();
  });

  it("rejects hostile filters before querying data", async () => {
    const response = await route.GET(new NextRequest("http://localhost/api/research/charts?limit=100000&ascSign=99"));
    expect(response.status).toBe(400);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("applies every parameterized placement and chart filter", async () => {
    await route.GET(new NextRequest("http://localhost/api/research/charts?ascSign=0&moonSign=1&moonNakshatra=3&dashaLord=Moon&placement=Saturn:sign:6&placement=Moon:house:2"));
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        ascSignIndex: 0, moonSignIndex: 1, moonNakshatraIndex: 3,
        birthMahadashaLord: "Moon",
        placementKeys: { hasEvery: ["Saturn:sign:6", "Moon:house:2"] },
      },
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      take: 21,
    }));
  });

  it("returns reduced fields with stable pagination and no owner/private identifiers", async () => {
    findMany.mockResolvedValue([
      record,
      { ...record, id: "public-2", kundli: { userId: "viewer-1" } },
    ]);
    const response = await route.GET(new NextRequest("http://localhost/api/research/charts?limit=1"));
    const body = await response.json();
    expect(body.nextCursor).toBe("public-1");
    expect(body.items).toHaveLength(1);
    expect(body.items[0]).toMatchObject({ id: "public-1", mine: false });
    const serialized = JSON.stringify(body);
    for (const value of ["private-kundli", "private-owner", "Private person", "1990-01-01", "placementKeys"]) {
      expect(serialized).not.toContain(value);
    }
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 2 }));
  });

  it("uses a cursor without returning raw owner joins, and applies the list cap", async () => {
    await route.GET(new NextRequest("http://localhost/api/research/charts?cursor=previous-id"));
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      cursor: { id: "previous-id" }, skip: 1,
    }));
    quota.mockResolvedValue("rate_limited");
    const capped = await route.GET(new NextRequest("http://localhost/api/research/charts"));
    expect(capped.status).toBe(429);
  });

  it("exports only GET", () => {
    expect(Object.keys(route)).toEqual(["GET"]);
  });
});
