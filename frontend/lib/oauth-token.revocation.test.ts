jest.mock("@vercel/functions", () => ({ metric: jest.fn() }));
jest.mock("@/lib/prisma", () => ({ prisma: { $transaction: jest.fn() } }));

import { metric } from "@vercel/functions";
import { prisma } from "@/lib/prisma";

import { commitOAuthTokenRevocation } from "./oauth-token";

const mockedMetric = metric as unknown as jest.Mock;
const agentUpdateMany = jest.fn();
const refreshUpdateMany = jest.fn();
const tx = {
  agentGrant: { updateMany: agentUpdateMany },
  oauthRefreshToken: { updateMany: refreshUpdateMany },
};
const revokedAt = new Date("2026-12-31T00:00:00.000Z");

beforeEach(() => {
  jest.clearAllMocks();
  mockedMetric.mockReset();
  (prisma.$transaction as unknown as jest.Mock).mockImplementation(
    async (operation: (transaction: typeof tx) => Promise<unknown>) => operation(tx),
  );
});

describe("commitOAuthTokenRevocation", () => {
  it("commits both existing revocations through the interactive client", async () => {
    await expect(commitOAuthTokenRevocation("grant-unit", revokedAt, "code_replay")).resolves.toBeUndefined();

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(agentUpdateMany).toHaveBeenCalledWith({
      where: { id: "grant-unit" }, data: { revokedAt },
    });
    expect(refreshUpdateMany).toHaveBeenCalledWith({
      where: { grantId: "grant-unit" }, data: { revokedAt },
    });
    expect(mockedMetric).toHaveBeenCalledWith("oauth.token.revocation", 1, {
      reason: "code_replay", outcome: "completed",
    });
    expect(mockedMetric).toHaveBeenCalledWith(
      "oauth.token.revocation.duration_ms",
      expect.any(Number),
      { reason: "code_replay", outcome: "completed" },
    );
    expect(JSON.stringify(mockedMetric.mock.calls)).not.toContain("grant-unit");
  });

  it("preserves the no-matching-grant fallback without changing ownership predicates", async () => {
    await commitOAuthTokenRevocation(null, revokedAt, "code_race");

    expect(agentUpdateMany).toHaveBeenCalledWith({ where: { id: "__none__" }, data: { revokedAt } });
    expect(refreshUpdateMany).toHaveBeenCalledWith({
      where: { grantId: "__none__" }, data: { revokedAt },
    });
    expect(mockedMetric).toHaveBeenCalledWith("oauth.token.revocation", 1, {
      reason: "code_race", outcome: "completed",
    });
  });

  it("rethrows the primary transaction error and records only bounded failure metadata", async () => {
    const primaryError = new Error("unit-provider-details");
    (prisma.$transaction as unknown as jest.Mock).mockRejectedValue(primaryError);

    await expect(commitOAuthTokenRevocation(
      "grant-not-in-metrics", revokedAt, "refresh_replay",
    )).rejects.toBe(primaryError);

    expect(mockedMetric).toHaveBeenCalledWith("oauth.token.revocation", 1, {
      reason: "refresh_replay", outcome: "error",
    });
    const serialized = JSON.stringify(mockedMetric.mock.calls);
    expect(serialized).not.toContain("unit-provider-details");
    expect(serialized).not.toContain("grant-not-in-metrics");
  });

  it("preserves success and the primary error when observability also fails", async () => {
    mockedMetric.mockImplementation(() => { throw new Error("unit-observability-failure"); });
    await expect(commitOAuthTokenRevocation("grant-unit", revokedAt, "code_replay")).resolves.toBeUndefined();

    const primaryError = new Error("unit-transaction-failure");
    (prisma.$transaction as unknown as jest.Mock).mockRejectedValue(primaryError);
    await expect(commitOAuthTokenRevocation("grant-unit", revokedAt, "refresh_replay")).rejects.toBe(primaryError);
  });
});
