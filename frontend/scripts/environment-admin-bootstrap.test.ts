jest.mock("@/lib/environment-operator", () => ({
  ...jest.requireActual<typeof import("@/lib/environment-operator")>("@/lib/environment-operator"),
  ensureEnvironmentOperator: jest.fn(),
}));
jest.mock("@/lib/prisma", () => ({ getRequiredPrismaClient: jest.fn() }));

const previousEnvironment = Object.fromEntries([
  "DATABASE_URL", "ADMIN_OPERATOR_LOGIN", "ADMIN_OPERATOR_PASSWORD", "ADMIN_OPERATOR_CREDENTIALS_VERSION",
].map((key) => [key, process.env[key]]));
const previousExitCode = process.exitCode;

beforeEach(() => {
  jest.resetModules();
  process.env.DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:55432/cwa_operator_test_environment_admin_v1";
  process.env.ADMIN_OPERATOR_LOGIN = "local.valid";
  process.env.ADMIN_OPERATOR_PASSWORD = "local-only-cli-validation-password";
  process.env.ADMIN_OPERATOR_CREDENTIALS_VERSION = "1";
  process.exitCode = 0;
});
afterEach(() => {
  jest.restoreAllMocks();
  for (const [key, value] of Object.entries(previousEnvironment)) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
  process.exitCode = previousExitCode;
});

async function runCli(options: { bootstrapFails: boolean; disconnectFails?: boolean }) {
  const stderr = jest.spyOn(process.stderr, "write").mockImplementation(() => true);
  const operatorModule = await import("@/lib/environment-operator");
  const prismaModule = await import("@/lib/prisma");
  const disconnect = options.disconnectFails
    ? jest.fn().mockRejectedValue(new Error("local-only-disconnect-sentinel"))
    : jest.fn(async () => undefined);
  jest.mocked(prismaModule.getRequiredPrismaClient).mockReturnValue({ $disconnect: disconnect } as never);
  if (options.bootstrapFails) {
    jest.mocked(operatorModule.ensureEnvironmentOperator).mockRejectedValue(
      new operatorModule.EnvironmentOperatorBootstrapError("identity_conflict"),
    );
  } else {
    jest.mocked(operatorModule.ensureEnvironmentOperator).mockResolvedValue({
      id: "local-root-id", role: "ADMIN", kind: "ENVIRONMENT_ADMIN", credentialsVersion: 1,
    });
  }
  await import("./environment-admin-bootstrap");
  await new Promise<void>((resolve) => setImmediate(resolve));
  return {
    output: stderr.mock.calls.map(([value]) => String(value)).join(""),
    disconnect,
  };
}

it("emits the bounded bootstrap reason with a failing exit while disconnecting", async () => {
  const { output, disconnect } = await runCli({ bootstrapFails: true });
  expect(output).toContain("[admin-env] Environment operator bootstrap failed: identity_conflict.");
  expect(output).not.toContain(process.env.ADMIN_OPERATOR_PASSWORD);
  expect(process.exitCode).toBe(1);
  expect(disconnect).toHaveBeenCalledTimes(1);
});

it("does not let a disconnect failure hide the original bounded bootstrap reason", async () => {
  const { output } = await runCli({ bootstrapFails: true, disconnectFails: true });
  expect(output).toContain("identity_conflict");
  expect(output).not.toContain("local-only-disconnect-sentinel");
  expect(output).not.toContain(process.env.ADMIN_OPERATOR_PASSWORD);
  expect(process.exitCode).toBe(1);
});

it("keeps an initially successful bootstrap fatal when disconnect fails, without credential output", async () => {
  const { output } = await runCli({ bootstrapFails: false, disconnectFails: true });
  expect(output).toContain("[admin-env] Could not verify environment operator configuration.");
  expect(output).not.toContain("local-only-disconnect-sentinel");
  expect(process.exitCode).toBe(1);
});
