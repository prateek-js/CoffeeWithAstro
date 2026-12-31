import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";

const LOCAL_DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:55432/cwa_operator_test_environment_admin_v1";
const TSX = resolve(process.cwd(), "node_modules/.bin/tsx");

function childEnvironment(additions: Record<string, string> = {}): NodeJS.ProcessEnv {
  // Do not pass the developer's credentials or dotenv files to a test child.
  return {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    CI: "1",
    NODE_ENV: "test",
    NEXT_TELEMETRY_DISABLED: "1",
    DOTENV_CONFIG_PATH: resolve(process.cwd(), "scripts/__missing_test_environment__.env"),
    ...additions,
  };
}

function runWithRecordingNpx(
  migrationStatus: string,
  bootstrapStatus = "0",
  options: { migrationOutput?: string; rootConfigured?: boolean } = {},
) {
  const directory = mkdtempSync(join(tmpdir(), "cwa-admin-build-test-"));
  const executable = join(directory, "npx");
  const logPath = join(directory, "calls.jsonl");
  try {
    // This recorder replaces only the slow/external CLI boundary. The actual
    // migration wrapper still chooses the commands, order and exit status.
    writeFileSync(executable, `#!/usr/bin/env node
const fs = require("node:fs");
fs.appendFileSync(process.env.ADMIN_DEPLOY_TEST_LOG, JSON.stringify(process.argv.slice(2)) + "\\n");
const migration = process.argv[2] === "prisma";
if (migration && process.env.TEST_MIGRATION_OUTPUT) process.stderr.write(process.env.TEST_MIGRATION_OUTPUT);
if (!migration && process.env.TEST_ROOT_CONFIGURED === "yes") process.stderr.write("[admin-env] Could not verify environment operator configuration.");
if (!migration && process.env.TEST_ROOT_CONFIGURED !== "yes") process.stdout.write("[admin-env] No environment operator configured; skipping.");
process.exit(Number(migration ? process.env.TEST_MIGRATION_STATUS : process.env.TEST_BOOTSTRAP_STATUS));
`);
    chmodSync(executable, 0o700);
    writeFileSync(logPath, "");
    const result = spawnSync(process.execPath, ["scripts/migrate-deploy.js"], {
      cwd: process.cwd(), encoding: "utf8", timeout: 15_000,
      env: childEnvironment({
        DATABASE_URL: LOCAL_DATABASE_URL,
        ADMIN_DEPLOY_TEST_LOG: logPath,
        PATH: `${directory}${delimiter}${process.env.PATH ?? ""}`,
        TEST_MIGRATION_STATUS: migrationStatus,
        TEST_BOOTSTRAP_STATUS: bootstrapStatus,
        TEST_MIGRATION_OUTPUT: options.migrationOutput ?? "",
        TEST_ROOT_CONFIGURED: options.rootConfigured ? "yes" : "no",
      }),
    });
    if (result.error) throw result.error;
    const trace = readFileSync(logPath, "utf8").trim();
    const calls: unknown = trace
      ? JSON.parse(`[${trace.split("\n").join(",")}]`)
      : [];
    return {
      status: result.status, calls, stdout: result.stdout ?? "", stderr: result.stderr ?? "",
    };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

it("runs the environment bootstrap after a successful migration", () => {
  const result = runWithRecordingNpx("0");
  expect(result.status).toBe(0);
  expect(result.calls).toEqual([
    ["prisma", "migrate", "deploy"],
    ["tsx", "scripts/environment-admin-bootstrap.ts"],
  ]);
});

it("does not run the environment bootstrap after a migration failure", () => {
  const result = runWithRecordingNpx("37");
  expect(result.status).toBe(37);
  expect(result.calls).toEqual([["prisma", "migrate", "deploy"]]);
});

it("propagates a bootstrap failure from the build database step", () => {
  const result = runWithRecordingNpx("0", "19");
  expect(result.status).toBe(19);
  expect(result.calls).toEqual([
    ["prisma", "migrate", "deploy"],
    ["tsx", "scripts/environment-admin-bootstrap.ts"],
  ]);
});

it.each(["P1001", "P1002"])("preserves the missing-root %s migration-skip behavior", (code) => {
  const result = runWithRecordingNpx("1", "0", {
    migrationOutput: `${code}: test-only connection failure`, rootConfigured: false,
  });
  expect(result.status).toBe(0);
  expect(result.calls).toEqual([
    ["prisma", "migrate", "deploy"],
    ["tsx", "scripts/environment-admin-bootstrap.ts"],
  ]);
  expect(result.stdout).toContain("[admin-env] No environment operator configured; skipping.");
  expect(result.stderr).toContain(code);
});

it.each(["P1001", "P1002"])("cannot hide a root bootstrap failure after %s", (code) => {
  const result = runWithRecordingNpx("1", "19", {
    migrationOutput: `${code}: test-only connection failure`, rootConfigured: true,
  });
  expect(result.status).toBe(19);
  expect(result.calls).toEqual([
    ["prisma", "migrate", "deploy"],
    ["tsx", "scripts/environment-admin-bootstrap.ts"],
  ]);
  expect(result.stderr).toContain("[admin-env] Could not verify environment operator configuration.");
});

it("skips the bootstrap CLI when no database URL is configured", () => {
  const result = spawnSync(TSX, ["scripts/environment-admin-bootstrap.ts"], {
    cwd: process.cwd(), encoding: "utf8", timeout: 15_000, env: childEnvironment(),
  });
  if (result.error) throw result.error;
  expect(result.status).toBe(0);
  expect(result.stdout).toContain("[admin-env] No database URL; skipping environment bootstrap.");
  expect(result.stderr).toBe("");
});

it("fails closed for invalid configuration without echoing configuration values", () => {
  const result = spawnSync(TSX, ["scripts/environment-admin-bootstrap.ts"], {
    cwd: process.cwd(), encoding: "utf8", timeout: 15_000,
    env: childEnvironment({
      DATABASE_URL: LOCAL_DATABASE_URL,
      ADMIN_OPERATOR_LOGIN: "pipeline.fixture",
      ADMIN_OPERATOR_PASSWORD: "short",
    }),
  });
  if (result.error) throw result.error;
  expect(result.status).toBe(1);
  const output = `${result.stdout}${result.stderr}`;
  expect(output).toContain("[admin-env] Environment operator configuration failed: password_length.");
  expect(output).not.toContain("pipeline.fixture");
  expect(output).not.toContain("short");
  expect(output).not.toContain("postgresql://");
});

it("identifies a reserved login without exposing any configured value", () => {
  const result = spawnSync(TSX, ["scripts/environment-admin-bootstrap.ts"], {
    cwd: process.cwd(), encoding: "utf8", timeout: 15_000,
    env: childEnvironment({
      DATABASE_URL: LOCAL_DATABASE_URL,
      ADMIN_OPERATOR_LOGIN: "legacy.owner",
      ADMIN_OPERATOR_PASSWORD: "local-only-password-for-a-reserved-name",
      ADMIN_UI_USERNAME: "legacy.owner",
    }),
  });
  if (result.error) throw result.error;
  expect(result.status).toBe(1);
  const output = `${result.stdout}${result.stderr}`;
  expect(output).toContain("[admin-env] Environment operator configuration failed: login_reserved.");
  expect(output).not.toContain("legacy.owner");
  expect(output).not.toContain("local-only-password-for-a-reserved-name");
});
