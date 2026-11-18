/**
 * Unit tests for the server-side profile gate (TASK-055 + the admin
 * override follow-up). Mocks Prisma, the override loader and
 * next/navigation's `redirect` (which throws NEXT_REDIRECT — asserted via
 * the thrown marker) and pins the gate's contract: DB-read profile,
 * fail-open default, both-audience pass-through, override-aware
 * classification, and the redirect target.
 */
jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
    },
  },
}));

jest.mock("@/lib/profile-overrides-server", () => ({
  loadAudienceOverrides: jest.fn(),
}));

jest.mock("next/navigation", () => ({
  redirect: jest.fn((href: string) => {
    const error = new Error(`NEXT_REDIRECT:${href}`) as Error & { digest?: string };
    error.digest = `NEXT_REDIRECT;replace;${href};307;`;
    throw error;
  }),
}));

import { prisma } from "@/lib/prisma";
import { loadAudienceOverrides } from "@/lib/profile-overrides-server";
import { LEGACY_PROFILE } from "@/lib/user-profile";

import { assertProfileAccess, getProfileForSession } from "./profile-guard";

const mockedFindUnique = prisma.user.findUnique as jest.Mock;
const mockedLoadOverrides = loadAudienceOverrides as jest.Mock;

const REDIRECT_ERROR = /NEXT_REDIRECT/;

describe("getProfileForSession", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedLoadOverrides.mockResolvedValue({});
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
    mockedLoadOverrides.mockResolvedValue({});
  });

  it("passes through and returns the gate context for a both-audience page", async () => {
    mockedFindUnique.mockResolvedValue({ profileType: "GENERAL" });

    await expect(assertProfileAccess("u1", "/dashboard")).resolves.toEqual({
      profile: "GENERAL",
      overrides: {},
    });
  });

  it("redirects a GENERAL user away from an astrologer page", async () => {
    mockedFindUnique.mockResolvedValue({ profileType: "GENERAL" });

    await expect(
      assertProfileAccess("u1", "/dashboard/chart"),
    ).rejects.toThrow(REDIRECT_ERROR);
  });

  it("lets an ASTROLOGER user open an astrologer page", async () => {
    mockedFindUnique.mockResolvedValue({ profileType: "ASTROLOGER" });

    const result = await assertProfileAccess("u1", "/dashboard/kundlis/k1/chart");
    expect(result.profile).toBe("ASTROLOGER");
  });

  it("classifies per-kundli tool pages by their tool segment", async () => {
    mockedFindUnique.mockResolvedValue({ profileType: "GENERAL" });

    await expect(
      assertProfileAccess("u1", "/dashboard/kundlis/k1/run-rules"),
    ).rejects.toThrow(REDIRECT_ERROR);

    await expect(
      assertProfileAccess("u1", "/dashboard/kundlis/k1/daily-brew"),
    ).resolves.toEqual({ profile: "GENERAL", overrides: {} });
  });

  it("passes non-dashboard paths through without consulting the profile", async () => {
    mockedFindUnique.mockResolvedValue({ profileType: "GENERAL" });

    await expect(assertProfileAccess("u1", "/pricing")).resolves.toEqual({
      profile: "GENERAL",
      overrides: {},
    });
    // The gate is dashboard-scoped; no extra reads were needed for the
    // decision itself (the single deduped read in this test is the one
    // the helper always makes to return the profile).
    expect(mockedFindUnique).toHaveBeenCalledTimes(1);
  });

  it("honors an admin override: a GENERAL user opens /dashboard/chart when it is overridden to both", async () => {
    mockedFindUnique.mockResolvedValue({ profileType: "GENERAL" });
    mockedLoadOverrides.mockResolvedValue({ "/dashboard/chart": "both" });

    const result = await assertProfileAccess("u1", "/dashboard/chart");
    expect(result.profile).toBe("GENERAL");
    expect(result.overrides).toEqual({ "/dashboard/chart": "both" });
  });

  it("honors an admin override the other way: an ASTROLOGER user is redirected from a page overridden to general", async () => {
    mockedFindUnique.mockResolvedValue({ profileType: "ASTROLOGER" });
    mockedLoadOverrides.mockResolvedValue({ "daily-brew": "general" });

    await expect(
      assertProfileAccess("u1", "/dashboard/kundlis/k1/daily-brew"),
    ).rejects.toThrow(REDIRECT_ERROR);
  });
});
