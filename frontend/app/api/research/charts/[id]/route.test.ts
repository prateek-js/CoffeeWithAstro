import { NextRequest } from "next/server";

jest.mock("@/lib/research-access", () => ({ resolveResearchAccess: jest.fn() }));
jest.mock("@/lib/research-quota", () => ({ consumeResearchView: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prisma: { publicChart: { findUnique: jest.fn() } },
}));

import { resolveResearchAccess } from "@/lib/research-access";
import { consumeResearchView } from "@/lib/research-quota";
import { prisma } from "@/lib/prisma";
import * as route from "./route";

const access = resolveResearchAccess as jest.Mock;
const quota = consumeResearchView as jest.Mock;
const findUnique = prisma.publicChart.findUnique as jest.Mock;
const record = {
  id: "public-1", kundliId: "private-kundli", birthYear: 1990, birthDate: "1990-01-01",
  placeCity: "Mumbai, India", ascSignIndex: 0, moonSignIndex: 1, moonNakshatraIndex: 3,
  birthMahadashaLord: "Moon",
  planets: [{ name: "Moon", signIndex: 1, house: 2, nakshatraIndex: 3, pada: 2, retrograde: false, longitude: 45.123 }],
  kundli: { userId: "private-owner" },
};

describe("GET /api/research/charts/[id]", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    access.mockResolvedValue({ ok: true, userId: "viewer-1", role: "USER" });
    quota.mockResolvedValue("ok");
    findUnique.mockResolvedValue(record);
  });

  const params = { params: Promise.resolve({ id: "public-1" }) };

  it("enforces browse access before reading the snapshot", async () => {
    access.mockResolvedValue({ ok: false, status: 403, reason: "premium_required" });
    expect((await route.GET(new NextRequest("http://localhost/api/research/charts/public-1"), params)).status).toBe(403);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("returns 404 for a missing or removed public snapshot without consuming a view", async () => {
    findUnique.mockResolvedValue(null);
    expect((await route.GET(new NextRequest("http://localhost/api/research/charts/removed"), params)).status).toBe(404);
    expect(quota).not.toHaveBeenCalled();
  });

  it("returns only reduced planets and records one detail view", async () => {
    const response = await route.GET(new NextRequest("http://localhost/api/research/charts/public-1"), params);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.planets).toEqual([{ name: "Moon", signIndex: 1, house: 2, nakshatraIndex: 3, pada: 2, retrograde: false }]);
    expect(quota).toHaveBeenCalledWith({ userId: "viewer-1", kind: "detail", publicChartId: "public-1" });
    expect(JSON.stringify(body)).not.toContain("private-owner");
    expect(JSON.stringify(body)).not.toContain("45.123");
  });

  it("returns daily-cap 429 without exposing chart data", async () => {
    quota.mockResolvedValue("rate_limited");
    const response = await route.GET(new NextRequest("http://localhost/api/research/charts/public-1"), params);
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "daily_research_limit_reached" });
  });

  it("exports only GET", () => {
    expect(Object.keys(route)).toEqual(["GET"]);
  });
});
