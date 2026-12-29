import type { Account, Session, User } from "next-auth";
import type { JWT } from "next-auth/jwt";

jest.mock("next-auth", () => ({
  __esModule: true,
  default: jest.fn(() => ({
    handlers: {},
    auth: jest.fn(),
    signIn: jest.fn(),
    signOut: jest.fn(),
  })),
}));

jest.mock("next-auth/providers/google", () => ({
  __esModule: true,
  default: jest.fn((options) => ({ id: "google", ...options })),
}));

jest.mock("next-auth/providers/credentials", () => ({
  __esModule: true,
  default: jest.fn((options) => ({ id: "credentials", ...options })),
}));

jest.mock("@auth/prisma-adapter", () => ({
  PrismaAdapter: jest.fn(() => ({})),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    subscription: {
      upsert: jest.fn(),
    },
  },
}));

jest.mock("@/lib/integration-accounts", () => ({
  verifyIntegrationCredentials: jest.fn(),
}));

jest.mock("next/navigation", () => ({
  redirect: jest.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));

import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { redirect } from "next/navigation";
import { authConfig } from "@/auth.config";
import { signIn } from "@/auth";
import { prisma } from "@/lib/prisma";
import { verifyIntegrationCredentials } from "@/lib/integration-accounts";
import { integrationSignInAction } from "@/app/(auth)/signin/actions";

type CallbackUser = User & { email?: string | null };
type SignInCallback = (args: {
  user: CallbackUser;
  account: Account | null;
}) => Promise<boolean>;
type JwtCallback = (args: {
  token: JWT;
  user?: CallbackUser;
}) => Promise<JWT>;
type SessionCallback = (args: { session: Session; token: JWT }) => Promise<Session>;
type CapturedConfig = {
  callbacks: {
    signIn: SignInCallback;
    jwt: JwtCallback;
    session: SessionCallback;
  };
  events: {
    signIn: (args: { user: CallbackUser }) => Promise<void>;
  };
};
type Authorize = (
  credentials: {
    login?: unknown;
    password?: unknown;
  },
  request?: Request,
) => Promise<User | null>;

const mockedNextAuth = NextAuth as unknown as jest.Mock;
const mockedCredentials = Credentials as unknown as jest.Mock;
const mockedSignIn = signIn as unknown as jest.Mock;
const mockedRedirect = redirect as unknown as jest.Mock;
const mockedVerify = verifyIntegrationCredentials as unknown as jest.Mock;
const mockedPrisma = prisma as unknown as {
  user: { findUnique: jest.Mock; update: jest.Mock };
  subscription: { upsert: jest.Mock };
};
const config = mockedNextAuth.mock.calls[0][0] as CapturedConfig;
const authorize = mockedCredentials.mock.calls[0][0].authorize as Authorize;
const originalAdminEmail = process.env.ADMIN_EMAIL;

function integrationToken(overrides: Partial<JWT> = {}): JWT {
  return {
    sub: "integration-1",
    role: "USER",
    profileType: "ASTROLOGER",
    accountKind: "INTEGRATION",
    credentialsVersion: 3,
    ...overrides,
  };
}

function session(): Session {
  return {
    expires: "2099-01-01T00:00:00.000Z",
    user: {
      id: "",
      role: "USER",
      profileType: "ASTROLOGER",
      email: null,
      name: null,
      image: null,
    },
  };
}

function credentialsForm(login = "acme.partner", password = "correct-password") {
  const formData = new FormData();
  formData.set("login", login);
  formData.set("password", password);
  return formData;
}

beforeEach(() => {
  jest.clearAllMocks();
  delete process.env.ADMIN_EMAIL;
});

afterAll(() => {
  if (originalAdminEmail === undefined) delete process.env.ADMIN_EMAIL;
  else process.env.ADMIN_EMAIL = originalAdminEmail;
});

describe("integration credentials provider", () => {
  it("returns an integration-only user with no password state for valid active credentials", async () => {
    mockedVerify.mockResolvedValue({ id: "integration-1", credentialsVersion: 3 });

    await expect(
      authorize({ login: "acme.partner", password: "correct-password" }),
    ).resolves.toEqual({
      id: "integration-1",
      role: "USER",
      accountKind: "INTEGRATION",
      credentialsVersion: 3,
    });
    expect(mockedVerify).toHaveBeenCalledWith("acme.partner", "correct-password", {
      networkKey: undefined,
    });
  });

  it("rejects personal, unknown, and wrong-password attempts identically", async () => {
    mockedVerify.mockResolvedValue(null);

    await expect(
      authorize({ login: "personal@example.com", password: "anything" }),
    ).resolves.toBeNull();
    await expect(
      authorize({ login: "unknown.partner", password: "anything" }),
    ).resolves.toBeNull();
    await expect(
      authorize({ login: "acme.partner", password: "wrong-password" }),
    ).resolves.toBeNull();
  });

  it("ignores spoofable forwarding headers unless a trusted proxy is explicitly configured", async () => {
    mockedVerify.mockResolvedValue({ id: "integration-1", credentialsVersion: 3 });
    const forwarded = new Request("http://localhost/api/auth/callback/credentials", {
      headers: { "x-forwarded-for": "198.51.100.8, 203.0.113.10" },
    });
    delete process.env.INTEGRATION_AUTH_TRUST_PROXY;
    await authorize({ login: "acme.partner", password: "correct-password" }, forwarded);
    expect(mockedVerify).toHaveBeenLastCalledWith("acme.partner", "correct-password", {
      networkKey: undefined,
    });

    process.env.INTEGRATION_AUTH_TRUST_PROXY = "true";
    await authorize({ login: "acme.partner", password: "correct-password" }, forwarded);
    expect(mockedVerify).toHaveBeenLastCalledWith("acme.partner", "correct-password", {
      networkKey: "203.0.113.10",
    });
    delete process.env.INTEGRATION_AUTH_TRUST_PROXY;
  });

  it("rejects malformed credential values without interpreting them", async () => {
    await expect(authorize({ login: 42, password: {} })).resolves.toBeNull();
    expect(mockedVerify).not.toHaveBeenCalled();
  });
});

describe("OAuth and subscription isolation", () => {
  it("keeps existing personal Google sign-in and free-subscription behavior", async () => {
    const user = { id: "personal-1", email: "person@example.com", accountKind: "PERSONAL" as const };
    mockedPrisma.user.findUnique.mockResolvedValue({ role: "USER", accountKind: "PERSONAL" });

    await expect(config.callbacks.signIn({ user, account: { provider: "google" } as Account })).resolves.toBe(true);
    await config.events.signIn({ user });

    expect(mockedPrisma.user.update).not.toHaveBeenCalled();
    expect(mockedPrisma.subscription.upsert).toHaveBeenCalledWith({
      where: { userId: "personal-1" },
      create: { userId: "personal-1", tier: "FREE" },
      update: {},
    });
  });

  it("blocks Google auto-link and ADMIN_EMAIL promotion for an integration", async () => {
    process.env.ADMIN_EMAIL = "acme@example.com";
    const user = {
      id: "integration-1",
      email: "ACME@example.com",
      accountKind: "INTEGRATION" as const,
    };

    await expect(config.callbacks.signIn({ user, account: { provider: "google" } as Account })).resolves.toBe(false);
    expect(mockedPrisma.user.update).not.toHaveBeenCalled();
  });

  it("never downgrades integration PREMIUM from the sign-in subscription upsert", async () => {
    process.env.ADMIN_EMAIL = "acme@example.com";
    mockedPrisma.user.findUnique.mockResolvedValue({ role: "USER", accountKind: "INTEGRATION" });

    await config.events.signIn({
      user: { id: "integration-1", email: "acme@example.com", accountKind: "INTEGRATION" as const },
    });

    expect(mockedPrisma.subscription.upsert).toHaveBeenCalledWith({
      where: { userId: "integration-1" },
      create: { userId: "integration-1", tier: "PREMIUM" },
      update: {},
    });
  });

  it("forces USER in an integration token even if a stale database role says ADMIN", async () => {
    mockedPrisma.user.findUnique.mockResolvedValue({
      role: "ADMIN",
      profileType: "ASTROLOGER",
      accountKind: "INTEGRATION",
      disabledAt: null,
      credentialsVersion: 3,
    });

    const token = await config.callbacks.jwt({
      token: {},
      user: { id: "integration-1", accountKind: "INTEGRATION", credentialsVersion: 3 },
    });

    expect(token.role).toBe("USER");
    expect(token.integrationDenied).toBe(false);
  });
});

describe("live integration session invalidation", () => {
  it("re-reads only integration status/version on every refresh", async () => {
    mockedPrisma.user.findUnique.mockResolvedValue({
      role: "USER",
      profileType: "ASTROLOGER",
      accountKind: "INTEGRATION",
      disabledAt: null,
      credentialsVersion: 3,
    });

    const token = await config.callbacks.jwt({ token: integrationToken() });

    expect(mockedPrisma.user.findUnique).toHaveBeenCalledTimes(1);
    expect(mockedPrisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: "integration-1" },
      select: {
        role: true,
        profileType: true,
        accountKind: true,
        disabledAt: true,
        credentialsVersion: true,
      },
    });
    expect(token.integrationDenied).toBe(false);
  });

  it.each([
    ["a credentials reset", { accountKind: "INTEGRATION", disabledAt: null, credentialsVersion: 4 }],
    ["a disabled account", { accountKind: "INTEGRATION", disabledAt: new Date("2026-12-29T00:00:00Z"), credentialsVersion: 3 }],
    ["a missing account", null],
    ["a wrong-kind account", { accountKind: "PERSONAL", disabledAt: null, credentialsVersion: 3 }],
  ])("denies an issued token after %s", async (_reason, row) => {
    mockedPrisma.user.findUnique.mockResolvedValue(row);

    const token = await config.callbacks.jwt({ token: integrationToken() });

    expect(token.integrationDenied).toBe(true);
  });

  it("does not re-read an ordinary personal session token", async () => {
    const before = integrationToken({ accountKind: "PERSONAL", credentialsVersion: undefined });

    const token = await config.callbacks.jwt({ token: before });

    expect(mockedPrisma.user.findUnique).not.toHaveBeenCalled();
    expect(token).toBe(before);
  });

  it("removes usable identity and role from a denied session", async () => {
    const denied = await config.callbacks.session({
      session: session(),
      token: integrationToken({ integrationDenied: true }),
    });

    expect(denied.integrationDenied).toBe(true);
    expect(denied.user).toBeUndefined();
  });

  it("exposes integration metadata without password state on a valid session", async () => {
    const valid = await config.callbacks.session({
      session: session(),
      token: integrationToken({ integrationDenied: false }),
    });

    expect(valid.integrationDenied).toBe(false);
    expect(valid.user).toMatchObject({
      id: "integration-1",
      role: "USER",
      accountKind: "INTEGRATION",
      credentialsVersion: 3,
    });
    expect(valid.user).not.toHaveProperty("password");
    expect(valid.user).not.toHaveProperty("passwordHash");
  });
});

describe("integrationSignInAction", () => {
  it("uses credentials sign-in and redirects to a safe callback", async () => {
    mockedSignIn.mockResolvedValue(undefined);

    await expect(
      integrationSignInAction("/dashboard/dream", credentialsForm()),
    ).rejects.toThrow("REDIRECT:/dashboard/dream");

    expect(mockedSignIn).toHaveBeenCalledWith("credentials", {
      login: "acme.partner",
      password: "correct-password",
      redirectTo: "/dashboard/dream",
      redirect: false,
    });
  });

  it.each([
    "https://outside.example",
    "//outside.example",
    "/\\outside.example",
    "/dashboard\\outside.example",
    "/\t/outside.example",
    "/\n/outside.example",
    "/\r/outside.example",
    "/\u0000/dashboard",
  ])(
    "falls back to /dashboard for invalid callback %s",
    async (callbackUrl) => {
      mockedSignIn.mockResolvedValue(undefined);

      await expect(
        integrationSignInAction(callbackUrl, credentialsForm()),
      ).rejects.toThrow("REDIRECT:/dashboard");
      expect(mockedSignIn).toHaveBeenCalledWith(
        "credentials",
        expect.objectContaining({ redirectTo: "/dashboard" }),
      );
    },
  );

  it.each(["unknown credentials", "wrong password", "disabled account"])(
    "converts %s into the same generic failure",
    async (message) => {
      mockedSignIn.mockRejectedValue(new Error(message));

      await expect(
        integrationSignInAction("/dashboard", credentialsForm()),
      ).rejects.toThrow("Invalid integration credentials.");
      expect(mockedRedirect).not.toHaveBeenCalled();
    },
  );
});
