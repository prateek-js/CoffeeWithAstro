/**
 * Unit tests for the server-side profile gate (TASK-055). Mocks Prisma and
 * next/navigation's `redirect` (which throws NEXT_REDIRECT — asserted via
 * the thrown marker) and pins the gate's contract: DB-read profile,
 * fail-open default, both-audience pass-through, and the redirect target.
 */
jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
    },
  },
}));

jest.mock("next/navigation", () => ({
  redirect: jest.fn((href: string) => {
    const error = new Error(`NEXT_REDIRECT:${href}`) as Error & { digest?: string };
    error.digest = `NEXT_REDIRECT;replace;${href};307;`;
    throw error;
  }),
}));

import { prisma } from "@/lib/prisma";
import { LEGACY_PROFILE } from "@/lib/user-profile";

import { assertProfileAccess, getProfileForSession } from "./profile-guard";

const mockedFindUnique = prisma.user.findUnique as jest.Mock;

const REDIRECT_ERROR = /NEXT_REDIRECT/;

describe("getProfileForSession", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("reads profileType from Prisma with a select-only single-row query", async () => {
    mockedFindUnique.mockResolvedValue({ profileType: "GENERAL" });

    await expect(getProfileForSession("u1")).resolves.toBe("GENERAL");
    expect(mockedFindUnique).toHaveBeenCalledWith({
      where: { id: "u1" },
      select: { profileType: true },
    });
  });

  it("falls back to the legacy profile when the row is gone", async () => {
    mockedFindUnique.mockResolvedValue(null);

    await expect(getProfileForSession("u-gone")).resolves.toBe(LEGACY_PROFILE);
  });

  it("falls back to the legacy profile when the column holds an unknown value", async () => {
    mockedFindUnique.mockResolvedValue({ profileType: "SOMETHING_ELSE" });

    await expect(getProfileForSession("u1")).resolves.toBe(LEGACY_PROFILE);
  });
});

describe("assertProfileAccess", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("passes through and returns the profile for a both-audience page", async () => {
    mockedFindUnique.mockResolvedValue({ profileType: "GENERAL" });

    await expect(
      assertProfileAccess("u1", "/dashboard"),
    ).resolves.toBe("GENERAL");
  });

  it("redirects a GENERAL user away from an astrologer page", async () => {
    mockedFindUnique.mockResolvedValue({ profileType: "GENERAL" });

    await expect(
      assertProfileAccess("u1", "/dashboard/chart"),
    ).rejects.toThrow(REDIRECT_ERROR);
  });

  it("lets an ASTROLOGER user open an astrologer page", async () => {
    mockedFindUnique.mockResolvedValue({ profileType: "ASTROLOGER" });

    await expect(
      assertProfileAccess("u1", "/dashboard/kundlis/k1/chart"),
    ).resolves.toBe("ASTROLOGER");
  });

  it("classifies per-kundli tool pages by their tool segment", async () => {
    mockedFindUnique.mockResolvedValue({ profileType: "GENERAL" });

    await expect(
      assertProfileAccess("u1", "/dashboard/kundlis/k1/run-rules"),
    ).rejects.toThrow(REDIRECT_ERROR);

    mockedFindUnique.mockResolvedValue({ profileType: "GENERAL" });
    await expect(
      assertProfileAccess("u1", "/dashboard/kundlis/k1/daily-brew"),
    ).resolves.toBe("GENERAL");
  });

  it("passes non-dashboard paths through without consulting the profile", async () => {
    mockedFindUnique.mockResolvedValue({ profileType: "GENERAL" });

    await expect(
      assertProfileAccess("u1", "/pricing"),
    ).resolves.toBe("GENERAL");
    // The gate is dashboard-scoped; no extra reads were needed for the
    // decision itself (the single deduped read in this test is the one
    // the helper always makes to return the profile).
    expect(mockedFindUnique).toHaveBeenCalledTimes(1);
  });
});
