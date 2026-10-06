jest.mock("@/lib/prisma", () => ({
  prisma: { featureFlag: { findMany: jest.fn() } },
}));

import { defaultFeatureModes } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";

import { GET } from "./route";

const findMany = prisma.featureFlag.findMany as jest.Mock;

describe("GET /api/feature-flags", () => {
  beforeEach(() => jest.clearAllMocks());

  it("is public and returns the resolved modes, uncached", async () => {
    findMany.mockResolvedValue([{ key: "navatara_report", mode: "HIDDEN" }]);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ flags: { ...defaultFeatureModes(), navatara_report: "HIDDEN" } });
  });

  it("serves defaults rather than an error when the database fails", async () => {
    findMany.mockRejectedValue(new Error("db down"));

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ flags: defaultFeatureModes() });
  });
});
