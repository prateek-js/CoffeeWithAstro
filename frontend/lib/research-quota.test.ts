jest.mock("@/lib/prisma", () => ({
  prisma: {
    researchViewLog: { count: jest.fn(), create: jest.fn() },
    $transaction: jest.fn(),
  },
}));

import { prisma } from "@/lib/prisma";
import {
  consumeResearchView,
  RESEARCH_DAILY_DETAIL_CAP,
  RESEARCH_DAILY_LIST_CAP,
} from "./research-quota";

const count = prisma.researchViewLog.count as jest.Mock;
const create = prisma.researchViewLog.create as jest.Mock;
const transaction = prisma.$transaction as jest.Mock;

describe("Research Lab daily quotas", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    transaction.mockImplementation(async (callback: (client: typeof prisma) => unknown) => callback(prisma));
  });

  it("allows the 300th list call but refuses the 301st without writing a log", async () => {
    count.mockResolvedValue(RESEARCH_DAILY_LIST_CAP - 1);
    await expect(consumeResearchView({ userId: "u1", kind: "list" })).resolves.toBe("ok");
    expect(create).toHaveBeenCalledWith({ data: { userId: "u1", kind: "list", publicChartId: null } });
    count.mockResolvedValue(RESEARCH_DAILY_LIST_CAP);
    await expect(consumeResearchView({ userId: "u1", kind: "list" })).resolves.toBe("rate_limited");
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("refuses the 201st detail call and records its public snapshot id only when allowed", async () => {
    count.mockResolvedValue(RESEARCH_DAILY_DETAIL_CAP - 1);
    await expect(consumeResearchView({ userId: "u1", kind: "detail", publicChartId: "public-1" })).resolves.toBe("ok");
    expect(create).toHaveBeenCalledWith({ data: { userId: "u1", kind: "detail", publicChartId: "public-1" } });
    count.mockResolvedValue(RESEARCH_DAILY_DETAIL_CAP);
    await expect(consumeResearchView({ userId: "u1", kind: "detail", publicChartId: "public-1" })).resolves.toBe("rate_limited");
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("counts from the current UTC day, not the server-local day", async () => {
    count.mockResolvedValue(0);
    await consumeResearchView({ userId: "u1", kind: "list", now: new Date("2026-12-16T23:30:00-05:00") });
    expect(count).toHaveBeenCalledWith({ where: {
      userId: "u1", kind: "list", createdAt: { gte: new Date("2026-12-17T00:00:00.000Z") },
    } });
  });

  it("retries a serializable conflict instead of allowing a concurrent cap bypass", async () => {
    transaction.mockImplementationOnce(() => Promise.reject({ code: "P2034" }));
    count.mockResolvedValue(0);
    await expect(consumeResearchView({ userId: "u1", kind: "list" })).resolves.toBe("ok");
    expect(transaction).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenCalledTimes(1);
  });
});
