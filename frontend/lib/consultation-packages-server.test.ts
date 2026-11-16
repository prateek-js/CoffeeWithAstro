jest.mock("@/lib/prisma", () => ({
  prisma: { consultationPackage: { findMany: jest.fn() } },
}));

import { CONSULTATION_PACKAGES } from "@/lib/contact-config";
import { loadConsultationPackages } from "@/lib/consultation-packages-server";
import { prisma } from "@/lib/prisma";

const findMany = prisma.consultationPackage.findMany as jest.Mock;

function row(id: string, priceInr: number, sortOrder: number) {
  return {
    id,
    title: `Title ${id}`,
    priceInr,
    sortOrder,
    duration: "10 min",
    scope: "One question",
    summary: "Summary",
    includes: ["A", "B"],
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

describe("loadConsultationPackages", () => {
  beforeEach(() => jest.clearAllMocks());

  it("maps rows in sortOrder and pads the index from position", async () => {
    findMany.mockResolvedValue([row("a", 275, 0), row("b", 502, 7)]);

    const packages = await loadConsultationPackages();

    expect(findMany).toHaveBeenCalledWith({ orderBy: { sortOrder: "asc" } });
    expect(packages).toEqual([
      {
        id: "a",
        index: "01",
        title: "Title a",
        priceInr: 275,
        duration: "10 min",
        scope: "One question",
        summary: "Summary",
        includes: ["A", "B"],
      },
      expect.objectContaining({ id: "b", index: "02", priceInr: 502 }),
    ]);
  });

  it("returns the built-in defaults when the database call throws", async () => {
    findMany.mockRejectedValue(new Error("db down"));
    expect(await loadConsultationPackages()).toEqual(CONSULTATION_PACKAGES);
  });

  it("returns an empty list (not the defaults) when the table is empty", async () => {
    findMany.mockResolvedValue([]);
    expect(await loadConsultationPackages()).toEqual([]);
  });
});
