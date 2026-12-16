jest.mock("@/lib/prisma", () => ({
  prisma: { subscription: { findUnique: jest.fn() } },
}));

import { prisma } from "@/lib/prisma";
import { getUserTier } from "./subscription-tier-server";

const findSubscription = prisma.subscription.findUnique as jest.Mock;

describe("getUserTier", () => {
  beforeEach(() => jest.clearAllMocks());

  it("treats ADMIN as Premium without relying on a subscription row", async () => {
    await expect(getUserTier("admin-1", "ADMIN")).resolves.toBe("PREMIUM");
    expect(findSubscription).not.toHaveBeenCalled();
  });

  it("uses the subscription tier when present", async () => {
    findSubscription.mockResolvedValueOnce({ tier: "PREMIUM", expiresAt: new Date("2000-01-01") });
    await expect(getUserTier("user-1", "USER")).resolves.toBe("PREMIUM");
    findSubscription.mockResolvedValueOnce({ tier: "FREE", expiresAt: null });
    await expect(getUserTier("user-1", "USER")).resolves.toBe("FREE");
  });

  it("defaults a missing row to FREE", async () => {
    findSubscription.mockResolvedValue(null);
    await expect(getUserTier("user-1", "USER")).resolves.toBe("FREE");
  });
});
