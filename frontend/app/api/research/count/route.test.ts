import { NextRequest } from "next/server";

jest.mock("@/lib/research-access", () => ({ resolveResearchAccess: jest.fn() }));
jest.mock("@/lib/prisma", () => ({ prisma: { publicChart: { count: jest.fn() } } }));

import { resolveResearchAccess } from "@/lib/research-access";
import { prisma } from "@/lib/prisma";
import * as route from "./route";

const access = resolveResearchAccess as jest.Mock;
const count = prisma.publicChart.count as jest.Mock;

describe("GET /api/research/count", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns only a number for an allowed free astrologer", async () => {
    access.mockResolvedValue({ ok: true, userId: "free-astrologer", role: "USER" });
    count.mockResolvedValue(7);
    const response = await route.GET(new NextRequest("http://localhost/api/research/count"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ count: 7 });
    expect(access).toHaveBeenCalledWith(expect.anything(), "count");
  });

  it("returns no count to a denied visitor", async () => {
    access.mockResolvedValue({ ok: false, status: 401, reason: "unauthorized" });
    expect((await route.GET(new NextRequest("http://localhost/api/research/count"))).status).toBe(401);
    expect(count).not.toHaveBeenCalled();
  });

  it("exports only GET", () => {
    expect(Object.keys(route)).toEqual(["GET"]);
  });
});
