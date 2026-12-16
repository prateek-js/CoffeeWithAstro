jest.mock("@/lib/resolve-session", () => ({ resolveSession: jest.fn() }));
jest.mock("@/lib/feature-flags-server", () => ({ loadFeatureModes: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    subscription: { findUnique: jest.fn() },
  },
}));

import { resolveSession } from "@/lib/resolve-session";
import { loadFeatureModes } from "@/lib/feature-flags-server";
import { prisma } from "@/lib/prisma";
import { resolveResearchAccess, type ResearchAccessLevel } from "./research-access";

const mockedSession = resolveSession as jest.Mock;
const mockedModes = loadFeatureModes as jest.Mock;
const mockedUser = prisma.user.findUnique as jest.Mock;
const mockedSubscription = prisma.subscription.findUnique as jest.Mock;
const request = new Request("http://localhost/api/research/charts");
const levels: ResearchAccessLevel[] = ["browse", "count", "publish"];

const principals = [
  { name: "GENERAL free", role: "USER", profile: "GENERAL", tier: "FREE" },
  { name: "GENERAL Premium", role: "USER", profile: "GENERAL", tier: "PREMIUM" },
  { name: "ASTROLOGER free", role: "USER", profile: "ASTROLOGER", tier: "FREE" },
  { name: "ASTROLOGER Premium", role: "USER", profile: "ASTROLOGER", tier: "PREMIUM" },
  { name: "ADMIN ASTROLOGER", role: "ADMIN", profile: "ASTROLOGER", tier: "FREE" },
  { name: "ADMIN GENERAL", role: "ADMIN", profile: "GENERAL", tier: "FREE" },
] as const;

describe("resolveResearchAccess", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedModes.mockResolvedValue({ research_lab: "PREMIUM" });
  });

  it("returns 401 before flag or database work for a signed-out visitor", async () => {
    mockedSession.mockResolvedValue(null);
    for (const level of levels) {
      await expect(resolveResearchAccess(request, level)).resolves.toEqual({
        ok: false,
        status: 401,
        reason: "unauthorized",
      });
    }
    expect(mockedModes).not.toHaveBeenCalled();
    expect(mockedUser).not.toHaveBeenCalled();
  });

  it.each(principals)("$name has the exact access at every level", async (principal) => {
    mockedSession.mockResolvedValue({ user: { id: "user-1", role: principal.role } });
    mockedUser.mockResolvedValue({ profileType: principal.profile });
    mockedSubscription.mockResolvedValue({ tier: principal.tier });

    for (const level of levels) {
      const access = await resolveResearchAccess(request, level);
      if (principal.profile === "GENERAL") {
        expect(access).toEqual({ ok: false, status: 403, reason: "astrologer_profile_required" });
      } else if (level === "browse" && principal.role !== "ADMIN" && principal.tier !== "PREMIUM") {
        expect(access).toEqual({ ok: false, status: 403, reason: "premium_required" });
      } else {
        expect(access).toEqual({ ok: true, userId: "user-1", role: principal.role });
      }
    }
  });

  it.each(["HIDDEN", "DISABLED", "FREE"])("blocks every level while the launch flag is %s", async (mode) => {
    mockedSession.mockResolvedValue({ user: { id: "user-1", role: "USER" } });
    mockedUser.mockResolvedValue({ profileType: "ASTROLOGER" });
    mockedSubscription.mockResolvedValue({ tier: "PREMIUM" });
    mockedModes.mockResolvedValue({ research_lab: mode });
    for (const level of levels) {
      await expect(resolveResearchAccess(request, level)).resolves.toEqual({
        ok: false,
        status: 403,
        reason: "feature_disabled",
      });
    }
  });

  it("does not grant legacy profile access to a session whose user row is gone", async () => {
    mockedSession.mockResolvedValue({ user: { id: "deleted-user", role: "USER" } });
    mockedUser.mockResolvedValue(null);
    await expect(resolveResearchAccess(request, "browse")).resolves.toEqual({
      ok: false,
      status: 401,
      reason: "unauthorized",
    });
  });
});
