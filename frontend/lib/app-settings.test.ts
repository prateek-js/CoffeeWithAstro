/**
 * Unit tests for the AppSettings singleton helper (Task E).
 */
jest.mock("@/lib/prisma", () => ({
  prisma: {
    appSettings: {
      upsert: jest.fn(),
    },
  },
}));

import { prisma } from "@/lib/prisma";

import { DEFAULT_MAX_FREE_KUNDLIS, getMaxFreeKundlis } from "./app-settings";

const mockedUpsert = prisma.appSettings.upsert as jest.Mock;

describe("getMaxFreeKundlis", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("always upserts the fixed 'singleton' id", async () => {
    mockedUpsert.mockResolvedValue({ maxFreeKundlis: 7 });

    const value = await getMaxFreeKundlis();

    expect(value).toBe(7);
    expect(mockedUpsert).toHaveBeenCalledWith({
      where: { id: "singleton" },
      update: {},
      create: { id: "singleton" },
    });
  });

  it("creates the row (with the schema default) when it is missing", async () => {
    // Prisma's upsert create path fills maxFreeKundlis from the column
    // default (5, migration 0007) — the caller doesn't pass it.
    mockedUpsert.mockResolvedValue({ maxFreeKundlis: 5 });

    const value = await getMaxFreeKundlis();

    expect(value).toBe(5);
    expect(mockedUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: { id: "singleton" },
      }),
    );
  });

  it("exposes the same default the AppSettings column seeds", () => {
    expect(DEFAULT_MAX_FREE_KUNDLIS).toBe(5);
  });
});
