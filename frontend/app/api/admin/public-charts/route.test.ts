import { NextRequest } from "next/server";

jest.mock("@/lib/admin-guard", () => ({ requireAdminBackendToken: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    publicChart: { count: jest.fn(), findMany: jest.fn() },
    publicChartEvent: { findMany: jest.fn() },
  },
}));

import { requireAdminBackendToken } from "@/lib/admin-guard";
import { prisma } from "@/lib/prisma";
import { GET } from "./route";

const guard = requireAdminBackendToken as jest.Mock;
const count = prisma.publicChart.count as jest.Mock;
const findMany = prisma.publicChart.findMany as jest.Mock;
const findEvents = prisma.publicChartEvent.findMany as jest.Mock;

describe("GET /api/admin/public-charts", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    guard.mockResolvedValue({ token: "admin-token" });
    count.mockResolvedValue(1);
    findMany.mockResolvedValue([{ id: "public-1", publishedAt: new Date("2026-12-01"), captionVersion: 1 }]);
    findEvents.mockResolvedValue([{ action: "PUBLISH", userId: "admin-auditable-user", kundliId: "audit-kundli", createdAt: new Date("2026-12-02"), captionVersion: 1 }]);
  });

  it("passes through unauthorized/password-gate denials before querying any data", async () => {
    const denied = new Response(JSON.stringify({ error: "admin_ui_session_required" }), { status: 401 });
    guard.mockResolvedValue({ error: denied });
    const response = await GET(new NextRequest("http://localhost/api/admin/public-charts"));
    expect(response.status).toBe(401);
    expect(count).not.toHaveBeenCalled();
  });

  it("returns reduced items and admin-only audit metadata without depending on the research launch flag", async () => {
    const response = await GET(new NextRequest("http://localhost/api/admin/public-charts"));
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.count).toBe(1);
    expect(body.items[0]).toMatchObject({ id: "public-1", label: expect.stringMatching(/^Chart /), captionVersion: 1 });
    expect(body.items[0]).not.toHaveProperty("kundliId");
    expect(body.events[0]).toMatchObject({ action: "PUBLISH", userId: "admin-auditable-user", kundliId: "audit-kundli" });
    expect(JSON.stringify(body.items)).not.toContain("admin-auditable-user");
  });
});
