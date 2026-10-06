jest.mock("@/lib/prisma", () => ({
  prisma: { featureFlag: { findMany: jest.fn() } },
}));

import { defaultFeatureModes } from "@/lib/feature-flags";
import { loadFeatureModes } from "@/lib/feature-flags-server";
import { prisma } from "@/lib/prisma";

const findMany = prisma.featureFlag.findMany as jest.Mock;

describe("loadFeatureModes", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns defaults when no overrides are stored", async () => {
    findMany.mockResolvedValue([]);
    expect(await loadFeatureModes()).toEqual(defaultFeatureModes());
  });

  it("applies stored overrides", async () => {
    findMany.mockResolvedValue([{ key: "navatara_report", mode: "PREMIUM" }]);
    expect(await loadFeatureModes()).toEqual({ ...defaultFeatureModes(), navatara_report: "PREMIUM" });
  });

  it("ignores stale rows (removed flag, invalid mode)", async () => {
    findMany.mockResolvedValue([
      { key: "removed_flag", mode: "HIDDEN" },
      { key: "navatara_report", mode: "???" },
    ]);
    expect(await loadFeatureModes()).toEqual(defaultFeatureModes());
  });

  it("fails safe to defaults when the database errors", async () => {
    findMany.mockRejectedValue(new Error("db down"));
    expect(await loadFeatureModes()).toEqual(defaultFeatureModes());
  });
});
