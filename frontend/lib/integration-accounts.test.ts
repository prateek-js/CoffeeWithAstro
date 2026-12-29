import { compare, hash } from "bcryptjs";

jest.mock("bcryptjs", () => {
  const actual = jest.requireActual<typeof import("bcryptjs")>("bcryptjs");
  return { ...actual, compare: jest.fn(actual.compare) };
});

jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      create: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    subscription: {
      create: jest.fn(),
      updateMany: jest.fn(),
    },
    payment: {
      create: jest.fn(),
    },
    kundli: {
      deleteMany: jest.fn(),
    },
    agentGrant: {
      updateMany: jest.fn(),
    },
    integrationAuditEvent: {
      create: jest.fn(),
    },
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
  },
}));

import { prisma } from "@/lib/prisma";
import {
  deleteIntegrationAccount,
  provisionIntegration,
  resetIntegrationPassword,
  revokeIntegrationGrant,
  setIntegrationDisabled,
  verifyIntegrationCredentials,
} from "./integration-accounts";

const mockedPrisma = prisma as unknown as {
  user: {
    create: jest.Mock;
    findUnique: jest.Mock;
    updateMany: jest.Mock;
    deleteMany: jest.Mock;
  };
  subscription: { create: jest.Mock; updateMany: jest.Mock };
  payment: { create: jest.Mock };
  kundli: { deleteMany: jest.Mock };
  agentGrant: { updateMany: jest.Mock };
  integrationAuditEvent: { create: jest.Mock };
  $transaction: jest.Mock;
  $queryRaw: jest.Mock;
  $executeRaw: jest.Mock;
};

const ACTOR_ID = "admin-user-1";
const INTEGRATION_ID = "integration-user-1";
const GRANT_ID = "grant-1";

beforeEach(() => {
  jest.clearAllMocks();
  mockedPrisma.$transaction.mockImplementation(
    async (callback: (tx: unknown) => Promise<unknown>) => callback(mockedPrisma),
  );
  mockedPrisma.user.findUnique.mockResolvedValue(null);
  mockedPrisma.user.create.mockResolvedValue({
    id: INTEGRATION_ID,
    integrationLogin: "acme.partner",
  });
  mockedPrisma.user.updateMany.mockResolvedValue({ count: 1 });
  mockedPrisma.user.deleteMany.mockResolvedValue({ count: 1 });
  mockedPrisma.agentGrant.updateMany.mockResolvedValue({ count: 1 });
  mockedPrisma.$queryRaw.mockResolvedValue([]);
  mockedPrisma.$executeRaw.mockResolvedValue(1);
});

describe("provisionIntegration", () => {
  it("normalizes the login and atomically creates an unprivileged Premium integration without payment", async () => {
    const result = await provisionIntegration(ACTOR_ID, {
      login: "  Acme.Partner  ",
      displayName: "Acme Partner",
    });

    expect(result).toEqual({
      id: INTEGRATION_ID,
      login: "acme.partner",
      temporaryPassword: expect.any(String),
      tier: "PREMIUM",
    });
    expect(mockedPrisma.user.findUnique).toHaveBeenCalledWith({
      where: { integrationLogin: "acme.partner" },
      select: { id: true },
    });
    const userData = mockedPrisma.user.create.mock.calls[0][0].data;
    expect(userData).toMatchObject({
      accountKind: "INTEGRATION",
      integrationLogin: "acme.partner",
      name: "Acme Partner",
      role: "USER",
      credentialsVersion: 0,
    });
    expect(userData.email).toMatch(/@integrations\.invalid$/);
    expect(userData.passwordHash).not.toBe(result.temporaryPassword);
    expect(Buffer.from(result.temporaryPassword, "base64url")).toHaveLength(32);
    expect(await compare(result.temporaryPassword, userData.passwordHash)).toBe(true);
    expect(userData.passwordHash).toMatch(/^\$2[aby]\$12\$/);
    expect(mockedPrisma.subscription.create).toHaveBeenCalledWith({
      data: {
        userId: INTEGRATION_ID,
        tier: "PREMIUM",
        tokenBalance: 0,
        freeQuestionsUsed: 0,
      },
    });
    expect(mockedPrisma.payment.create).not.toHaveBeenCalled();
    expect(mockedPrisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it("rejects a normalized duplicate before creating any rows", async () => {
    mockedPrisma.user.findUnique.mockResolvedValue({ id: "existing-integration" });

    await expect(
      provisionIntegration(ACTOR_ID, {
        login: " ACME.PARTNER ",
        displayName: "Duplicate",
      }),
    ).rejects.toThrow("Integration login is already in use");
    expect(mockedPrisma.user.create).not.toHaveBeenCalled();
    expect(mockedPrisma.subscription.create).not.toHaveBeenCalled();
    expect(mockedPrisma.$transaction).not.toHaveBeenCalled();
  });
});

describe("verifyIntegrationCredentials", () => {
  let passwordHash: string;

  beforeAll(async () => {
    passwordHash = await hash("correct-password", 12);
  });

  function integrationRow(overrides: Record<string, unknown> = {}) {
    return {
      id: INTEGRATION_ID,
      accountKind: "INTEGRATION",
      passwordHash,
      disabledAt: null,
      credentialsVersion: 3,
      ...overrides,
    };
  }

  it("returns only stable identity and version for a matching enabled integration", async () => {
    mockedPrisma.user.findUnique.mockResolvedValue(integrationRow());

    await expect(
      verifyIntegrationCredentials(" ACME.PARTNER ", "correct-password"),
    ).resolves.toEqual({ id: INTEGRATION_ID, credentialsVersion: 3 });
  });

  it("rejects a wrong password", async () => {
    mockedPrisma.user.findUnique.mockResolvedValue(integrationRow());

    await expect(
      verifyIntegrationCredentials("acme.partner", "wrong-password"),
    ).resolves.toBeNull();
  });

  it("rejects disabled, personal, and unknown accounts without exposing why", async () => {
    mockedPrisma.user.findUnique
      .mockResolvedValueOnce(integrationRow({ disabledAt: new Date("2026-12-29T00:00:00Z") }))
      .mockResolvedValueOnce(integrationRow({ accountKind: "PERSONAL" }))
      .mockResolvedValueOnce(null);

    await expect(
      verifyIntegrationCredentials("acme.partner", "correct-password"),
    ).resolves.toBeNull();
    await expect(
      verifyIntegrationCredentials("acme.partner", "correct-password"),
    ).resolves.toBeNull();
    await expect(
      verifyIntegrationCredentials("unknown", "correct-password"),
    ).resolves.toBeNull();
    expect(compare).toHaveBeenCalledTimes(3);
  });

  it("rejects old credentials when reset completes during bcrypt comparison", async () => {
    let currentRow = integrationRow();
    let comparisonStarted!: () => void;
    let finishComparison!: (matches: boolean) => void;
    const started = new Promise<void>((resolve) => {
      comparisonStarted = resolve;
    });
    const comparison = new Promise<boolean>((resolve) => {
      finishComparison = resolve;
    });
    (compare as jest.Mock).mockImplementationOnce(() => {
      comparisonStarted();
      return comparison;
    });
    mockedPrisma.user.findUnique.mockImplementation(async () => ({ ...currentRow }));
    mockedPrisma.user.updateMany.mockImplementation(
      async (update: {
        data: { passwordHash: string; credentialsVersion: { increment: number } };
      }) => {
        currentRow = {
          ...currentRow,
          passwordHash: update.data.passwordHash,
          credentialsVersion:
            currentRow.credentialsVersion + update.data.credentialsVersion.increment,
        };
        return { count: 1 };
      },
    );

    const verification = verifyIntegrationCredentials("acme.partner", "correct-password");
    await started;
    await resetIntegrationPassword(ACTOR_ID, INTEGRATION_ID);
    finishComparison(true);

    await expect(verification).resolves.toBeNull();
    expect(mockedPrisma.user.findUnique).toHaveBeenCalledTimes(3);
    expect(mockedPrisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: INTEGRATION_ID, accountKind: "INTEGRATION" },
      data: {
        credentialsVersion: { increment: 1 },
        passwordHash: expect.any(String),
      },
    });
  });
});

describe("integration lifecycle", () => {
  it("reset rotates only the password hash and credential version", async () => {
    const result = await resetIntegrationPassword(ACTOR_ID, INTEGRATION_ID);
    const update = mockedPrisma.user.updateMany.mock.calls[0][0];

    expect(Buffer.from(result.temporaryPassword, "base64url")).toHaveLength(32);
    expect(update.where).toEqual({ id: INTEGRATION_ID, accountKind: "INTEGRATION" });
    expect(update.data.credentialsVersion).toEqual({ increment: 1 });
    expect(await compare(result.temporaryPassword, update.data.passwordHash)).toBe(true);
    expect(mockedPrisma.agentGrant.updateMany).not.toHaveBeenCalled();
    expect(mockedPrisma.kundli.deleteMany).not.toHaveBeenCalled();
    expect(mockedPrisma.subscription.updateMany).not.toHaveBeenCalled();
  });

  it("disable revokes every active grant without deleting charts, and re-enable leaves them revoked", async () => {
    await setIntegrationDisabled(ACTOR_ID, INTEGRATION_ID, true);

    expect(mockedPrisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: INTEGRATION_ID, accountKind: "INTEGRATION" },
      data: { disabledAt: expect.any(Date) },
    });
    expect(mockedPrisma.agentGrant.updateMany).toHaveBeenCalledWith({
      where: { userId: INTEGRATION_ID, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(mockedPrisma.kundli.deleteMany).not.toHaveBeenCalled();

    mockedPrisma.agentGrant.updateMany.mockClear();
    await setIntegrationDisabled(ACTOR_ID, INTEGRATION_ID, false);
    expect(mockedPrisma.user.updateMany).toHaveBeenLastCalledWith({
      where: { id: INTEGRATION_ID, accountKind: "INTEGRATION" },
      data: { disabledAt: null },
    });
    expect(mockedPrisma.agentGrant.updateMany).not.toHaveBeenCalled();
  });

  it("grant revocation cannot target another account or a personal user", async () => {
    await revokeIntegrationGrant(ACTOR_ID, INTEGRATION_ID, GRANT_ID);
    expect(mockedPrisma.agentGrant.updateMany).toHaveBeenCalledWith({
      where: {
        id: GRANT_ID,
        userId: INTEGRATION_ID,
        user: { accountKind: "INTEGRATION" },
      },
      data: { revokedAt: expect.any(Date) },
    });

    mockedPrisma.agentGrant.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(
      revokeIntegrationGrant(ACTOR_ID, "another-integration", GRANT_ID),
    ).rejects.toThrow("Integration grant not found");
    expect(mockedPrisma.user.deleteMany).not.toHaveBeenCalled();
  });

  it("account deletion is constrained to integrations", async () => {
    await deleteIntegrationAccount(ACTOR_ID, INTEGRATION_ID);
    expect(mockedPrisma.user.deleteMany).toHaveBeenCalledWith({
      where: { id: INTEGRATION_ID, accountKind: "INTEGRATION" },
    });

    mockedPrisma.user.deleteMany.mockResolvedValueOnce({ count: 0 });
    await expect(deleteIntegrationAccount(ACTOR_ID, "personal-user")).rejects.toThrow(
      "Integration account not found",
    );
  });

  it("audit arguments contain only safe lifecycle metadata and no password, hash, or body", async () => {
    const provision = await provisionIntegration(ACTOR_ID, {
      login: "acme.partner",
      displayName: "Acme Partner",
    });
    const reset = await resetIntegrationPassword(ACTOR_ID, INTEGRATION_ID);
    await setIntegrationDisabled(ACTOR_ID, INTEGRATION_ID, true);
    await revokeIntegrationGrant(ACTOR_ID, INTEGRATION_ID, GRANT_ID);
    await deleteIntegrationAccount(ACTOR_ID, INTEGRATION_ID);

    const audits = mockedPrisma.integrationAuditEvent.create.mock.calls.map(([args]) => args.data);
    expect(audits).toHaveLength(5);
    for (const audit of audits) {
      expect(Object.keys(audit).sort()).toEqual([
        "action",
        "actorUserId",
        "grantId",
        "integrationUserId",
        "outcome",
      ]);
      expect(audit).toMatchObject({ actorUserId: ACTOR_ID, outcome: "SUCCESS" });
    }
    const serialized = JSON.stringify(audits);
    expect(serialized).not.toContain(provision.temporaryPassword);
    expect(serialized).not.toContain(reset.temporaryPassword);
    expect(serialized).not.toContain(mockedPrisma.user.create.mock.calls[0][0].data.passwordHash);
    expect(serialized).not.toContain("Acme Partner");
  });
});
