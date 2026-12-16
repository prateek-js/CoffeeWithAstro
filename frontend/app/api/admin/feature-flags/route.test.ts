/**
 * Unit tests for the admin feature-flags route (TASK-039). Same guard mocking
 * conventions as `app/api/admin/settings/route.test.ts`.
 */
jest.mock("@/auth", () => ({ auth: jest.fn() }));
jest.mock("@/lib/admin-auth", () => ({
  getAdminUiSessionCookie: jest.fn(),
  isAdminUiSessionValid: jest.fn(),
}));
jest.mock("@/lib/backend-token", () => ({ getBackendToken: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    featureFlag: { findMany: jest.fn(), upsert: jest.fn(), deleteMany: jest.fn() },
  },
}));

import { NextRequest } from "next/server";

import { auth } from "@/auth";
import { getAdminUiSessionCookie, isAdminUiSessionValid } from "@/lib/admin-auth";
import { getBackendToken } from "@/lib/backend-token";
import { FEATURE_KEYS } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";

import { GET, PATCH } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const findMany = prisma.featureFlag.findMany as jest.Mock;
const upsert = prisma.featureFlag.upsert as jest.Mock;
const deleteMany = prisma.featureFlag.deleteMany as jest.Mock;

function fakeSession(userId: string, role: "USER" | "ADMIN") {
  return { user: { id: userId, role }, expires: new Date(Date.now() + 3_600_000).toISOString() } as never;
}

function patchRequest(body: unknown) {
  return new NextRequest("http://localhost/api/admin/feature-flags", {
    method: "PATCH",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

describe("/api/admin/feature-flags", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getAdminUiSessionCookie as jest.Mock).mockResolvedValue("admin-ui-token");
    (isAdminUiSessionValid as jest.Mock).mockResolvedValue(true);
    mockedAuth.mockResolvedValue(fakeSession("admin-1", "ADMIN"));
    (getBackendToken as jest.Mock).mockResolvedValue("minted");
    findMany.mockResolvedValue([]);
    upsert.mockResolvedValue({});
    deleteMany.mockResolvedValue({ count: 1 });
  });

  describe("auth", () => {
    it("rejects unauthenticated requests with 401", async () => {
      mockedAuth.mockResolvedValue(null);
      expect((await GET()).status).toBe(401);
      expect((await PATCH(patchRequest({ key: "navatara_report", mode: "HIDDEN" }))).status).toBe(401);
      expect(upsert).not.toHaveBeenCalled();
    });

    it("rejects non-admins with 403", async () => {
      mockedAuth.mockResolvedValue(fakeSession("user-1", "USER"));
      expect((await GET()).status).toBe(403);
      expect((await PATCH(patchRequest({ key: "navatara_report", mode: "HIDDEN" }))).status).toBe(403);
      expect(upsert).not.toHaveBeenCalled();
    });

    it("rejects a missing admin-UI password session with 401", async () => {
      (isAdminUiSessionValid as jest.Mock).mockResolvedValue(false);
      expect((await GET()).status).toBe(401);
      expect(upsert).not.toHaveBeenCalled();
    });
  });

  describe("GET", () => {
    type AdminFlagJson = Record<string, unknown> & { key: string };
    const flagOf = (body: { flags: AdminFlagJson[] }, key: string) => body.flags.find((f) => f.key === key)!;

    it("lists every registered flag at its default when nothing is overridden", async () => {
      const response = await GET();
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.groups).toEqual(["Chart views", "Features"]);
      expect(body.flags).toHaveLength(FEATURE_KEYS.length);
      for (const flag of body.flags) {
        // Family defaults to PREMIUM; pricing/upgrade and legal-gated Research default to HIDDEN.
        const mode =
          flag.key === "family_charts"
            ? "PREMIUM"
            : flag.key === "pricing_page" || flag.key === "upgrade_premium" || flag.key === "research_lab"
              ? "HIDDEN"
              : "FREE";
        expect(flag).toMatchObject({ defaultMode: mode, mode, overridden: false, updatedAt: null });
      }
      expect(flagOf(body, "navatara_report")).toMatchObject({
        label: "Navatara Chakra report",
        group: "Chart views",
        platforms: ["web", "mobile"],
        note: null,
        allowedModes: ["FREE", "PREMIUM", "DISABLED", "HIDDEN"],
      });
    });

    it("exposes platform limits, notes and restricted modes", async () => {
      const body = await (await GET()).json();
      expect(flagOf(body, "transit_chart").platforms).toEqual(["web", "mobile"]);
      expect(flagOf(body, "transit_chart").allowedModes).toEqual(["FREE", "PREMIUM", "DISABLED", "HIDDEN"]);
      expect(flagOf(body, "ai_assistant").platforms).toEqual(["mobile"]);
      expect(flagOf(body, "three_d_chart").allowedModes).toEqual(["FREE", "DISABLED", "HIDDEN"]);
      expect(flagOf(body, "three_d_chart").note).toContain("purchase");
    });

    it("reports a stored override with its timestamp", async () => {
      findMany.mockResolvedValue([
        { key: "navatara_report", mode: "PREMIUM", updatedAt: new Date("2026-10-06T00:00:00Z") },
      ]);
      const body = await (await GET()).json();
      expect(flagOf(body, "navatara_report")).toMatchObject({
        mode: "PREMIUM",
        overridden: true,
        updatedAt: "2026-10-06T00:00:00.000Z",
      });
      expect(flagOf(body, "kp_table")).toMatchObject({ mode: "FREE", overridden: false });
    });

    it("does not count an override equal to the default, or an invalid stored mode, as overridden", async () => {
      findMany.mockResolvedValue([{ key: "navatara_report", mode: "FREE", updatedAt: new Date() }]);
      expect(flagOf(await (await GET()).json(), "navatara_report").overridden).toBe(false);

      findMany.mockResolvedValue([{ key: "navatara_report", mode: "junk", updatedAt: new Date() }]);
      expect(flagOf(await (await GET()).json(), "navatara_report")).toMatchObject({ mode: "FREE", overridden: false });
    });

    it("ignores a stored mode the flag does not allow", async () => {
      findMany.mockResolvedValue([{ key: "three_d_chart", mode: "PREMIUM", updatedAt: new Date() }]);
      expect(flagOf(await (await GET()).json(), "three_d_chart")).toMatchObject({ mode: "FREE", overridden: false });
    });
  });

  describe("PATCH", () => {
    it.each(["FREE", "PREMIUM", "DISABLED", "HIDDEN"])("stores mode %s", async (mode) => {
      const response = await PATCH(patchRequest({ key: "navatara_report", mode }));

      expect(response.status).toBe(200);
      expect(upsert).toHaveBeenCalledWith({
        where: { key: "navatara_report" },
        update: { mode },
        create: { key: "navatara_report", mode },
      });
      expect(deleteMany).not.toHaveBeenCalled();
    });

    it("returns the refreshed list after a change", async () => {
      findMany.mockResolvedValue([{ key: "navatara_report", mode: "HIDDEN", updatedAt: new Date() }]);
      const body = await (await PATCH(patchRequest({ key: "navatara_report", mode: "HIDDEN" }))).json();
      expect(body.groups).toEqual(["Chart views", "Features"]);
      expect(body.flags.find((f: { key: string }) => f.key === "navatara_report")).toMatchObject({
        mode: "HIDDEN",
        overridden: true,
      });
    });

    it("resets to the default by deleting the override when mode is null", async () => {
      const response = await PATCH(patchRequest({ key: "navatara_report", mode: null }));

      expect(response.status).toBe(200);
      expect(deleteMany).toHaveBeenCalledWith({ where: { key: "navatara_report" } });
      expect(upsert).not.toHaveBeenCalled();
    });

    it.each(["FREE", "DISABLED", "HIDDEN"])("accepts %s for a flag with restricted modes", async (mode) => {
      const response = await PATCH(patchRequest({ key: "three_d_chart", mode }));
      expect(response.status).toBe(200);
      expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ update: { mode } }));
    });

    it("422s on Premium for a flag that sells its own access, naming the allowed modes", async () => {
      for (const key of ["three_d_chart"]) {
        const response = await PATCH(patchRequest({ key, mode: "PREMIUM" }));
        expect(response.status).toBe(422);
        expect((await response.json()).fields.mode).toContain("FREE, DISABLED, HIDDEN");
      }
      expect(upsert).not.toHaveBeenCalled();
    });

    it("422s on an unknown flag key", async () => {
      const response = await PATCH(patchRequest({ key: "made_up", mode: "HIDDEN" }));
      expect(response.status).toBe(422);
      expect((await response.json()).fields.key).toBeDefined();
      expect(upsert).not.toHaveBeenCalled();
    });

    it.each(["free", "", 5, undefined])("422s on invalid mode %p", async (mode) => {
      const response = await PATCH(patchRequest({ key: "navatara_report", mode }));
      expect(response.status).toBe(422);
      expect((await response.json()).fields.mode).toContain("FREE, PREMIUM, DISABLED, HIDDEN");
      expect(upsert).not.toHaveBeenCalled();
      expect(deleteMany).not.toHaveBeenCalled();
    });

    it("400s on malformed JSON and 422s on a non-object body", async () => {
      expect((await PATCH(patchRequest("{not json"))).status).toBe(400);
      expect((await PATCH(patchRequest("null"))).status).toBe(422);
    });

    it("rejects prototype-key tricks", async () => {
      expect((await PATCH(patchRequest({ key: "__proto__", mode: "HIDDEN" }))).status).toBe(422);
      expect((await PATCH(patchRequest({ key: "constructor", mode: "HIDDEN" }))).status).toBe(422);
    });
  });
});
