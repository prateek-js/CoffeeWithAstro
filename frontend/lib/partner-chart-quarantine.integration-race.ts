/** Opt-in real mobile-JWT + Prisma + PostgreSQL multi-tenant Next route proof. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import test from "node:test";
import { SignJWT } from "jose";

import { PrismaClient } from "@/app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { prisma } from "./prisma";

const REQUIRED_URL = "postgresql://postgres:postgres@127.0.0.1:55432/cwa_partner_verify_20261229";
const SECRET = "next-real-quarantine-local-only-secret";
const ENABLED = process.env.TEST_PARTNER_DATABASE_URL === REQUIRED_URL;
const STATUSES = ["PROCESSING", "FAILED_PERMANENT", "FAILED_RETRYABLE"] as const;
const prefix = `next_quarantine_${randomUUID().replaceAll("-", "")}`;
const owner = `${prefix}_owner`;
const other = `${prefix}_other`;
const admin = `${prefix}_admin`;
const personal = `${prefix}_personal`;
const port = 39_000 + Math.floor(Math.random() * 1_000);
const baseUrl = `http://127.0.0.1:${port}`;
let nextServer: ChildProcess | undefined;
const realPrisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: REQUIRED_URL }) });

async function headers(userId: string, role = "USER") {
  const token = await new SignJWT({ role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(new TextEncoder().encode(SECRET));
  return { Authorization: `Bearer ${token}` };
}

async function api(id: string | null, auth: Record<string, string>, method = "GET", body?: unknown) {
  const suffix = id === null ? "" : `/${encodeURIComponent(id)}`;
  return fetch(`${baseUrl}/api/kundli${suffix}`, {
    method,
    headers: { ...auth, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function run(name: string, fn: () => Promise<void>) {
  test(name, { skip: !ENABLED, timeout: 30_000 }, fn);
}

test.before(async () => {
  if (!ENABLED) return;
  assert.equal(process.env.DATABASE_URL, REQUIRED_URL);
  assert.equal(process.env.AUTH_SECRET, SECRET);
  await realPrisma.user.createMany({
    data: [
      { id: owner, email: `${owner}@example.invalid`, accountKind: "INTEGRATION", role: "USER" },
      { id: other, email: `${other}@example.invalid`, accountKind: "INTEGRATION", role: "USER" },
      { id: admin, email: `${admin}@example.invalid`, accountKind: "PERSONAL", role: "ADMIN" },
    ],
  });
  await realPrisma.kundli.create({
    data: {
      id: personal, userId: owner, name: "Personal", dateOfBirth: new Date("1990-01-01T00:00:00.000Z"),
      timeOfBirth: "12:00", placeOfBirth: "Test place", latitude: 1, longitude: 2,
    },
  });
  for (const status of [...STATUSES, "READY"] as const) {
    const kundliId = `${prefix}_${status}`;
    await realPrisma.kundli.create({
      data: {
        id: kundliId, userId: owner, name: "Partner subject", dateOfBirth: new Date("1990-01-01T00:00:00.000Z"),
        timeOfBirth: "12:00", placeOfBirth: "Test place", latitude: 1, longitude: 2,
        partnerChart: {
          create: {
            id: `${kundliId}_relation`, chartRef: `cwr_${kundliId}`,
            integrationUserId: owner, consentPolicyVersion: "2026-12-29",
            consentPurposes: ["chart_generation", "gemini_question_interpretation", "explicitly_approved_export"],
            consentAttestedAt: new Date(), status, actorGrantId: "live-grant-at-ingestion",
            actorClientId: "live-client-at-ingestion",
          },
        },
      },
    });
  }
  assert.equal(ENABLED, true);
  nextServer = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-p", String(port)], {
    cwd: process.cwd(), env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" }, stdio: "ignore",
  });
  for (let attempt = 0; attempt < 200; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/api/kundli`);
      if (response.status === 401) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("Timed out starting the local Next.js verification server");
});

run("own list contains personal and READY rows but no non-ready internal IDs", async () => {
  const response = await api(null, await headers(owner));
  const ids = (await response.json()).map((row: { id: string }) => row.id);
  assert.equal(response.status, 200);
  assert.ok(ids.includes(personal));
  assert.ok(ids.includes(`${prefix}_READY`));
  for (const status of STATUSES) assert.ok(!ids.includes(`${prefix}_${status}`));
});

for (const status of STATUSES) {
  run(`owner and other integration cannot get/update/delete ${status}`, async () => {
    const id = `${prefix}_${status}`;
    for (const identity of [owner, other]) {
      const auth = await headers(identity);
      assert.equal((await api(id, auth)).status, 404);
      assert.equal((await api(id, auth, "PATCH", { name: "forbidden edit" })).status, 404);
      assert.equal((await api(id, auth, "DELETE")).status, 404);
    }
    const stored = await realPrisma.kundli.findUnique({ where: { id }, include: { partnerChart: true } });
    assert.equal(stored?.name, "Partner subject");
    assert.equal(stored?.partnerChart?.status, status);
  });
}

run("admin cannot bypass non-ready lifecycle for an internal ID", async () => {
  const id = `${prefix}_PROCESSING`;
  const response = await api(id, await headers(admin, "ADMIN"));
  assert.equal(response.status, 404);
});

run("READY generic reads work but legacy mutation still follows ingestion ownership", async () => {
  const id = `${prefix}_READY`;
  const read = await api(id, await headers(owner));
  assert.equal(read.status, 200);
  assert.equal((await read.json()).partnerChart, undefined);
  assert.equal((await api(id, await headers(owner), "PATCH", { name: "forbidden edit" })).status, 404);
  assert.equal((await api(id, await headers(owner), "DELETE")).status, 404);
  assert.ok(await realPrisma.kundli.findUnique({ where: { id } }));
  assert.equal((await api(id, await headers(other))).status, 403);
});

run("ordinary personal chart edit and delete remain compatible", async () => {
  const auth = await headers(owner);
  const changed = await api(personal, auth, "PATCH", { name: "Updated personal" });
  assert.equal(changed.status, 200);
  assert.equal((await changed.json()).name, "Updated personal");
  assert.equal((await api(personal, auth, "DELETE")).status, 204);
  assert.equal(await realPrisma.kundli.findUnique({ where: { id: personal } }), null);
});

test.after(async () => {
  if (!ENABLED) return;
  const server = nextServer;
  server?.kill("SIGTERM");
  if (server) await new Promise<void>((resolve) => server.once("exit", () => resolve()));
  await realPrisma.user.deleteMany({ where: { id: { in: [owner, other, admin] } } });
  await Promise.all([realPrisma.$disconnect(), prisma.$disconnect()]);
});
