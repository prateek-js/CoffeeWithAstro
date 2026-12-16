import { NextRequest } from "next/server";

jest.mock("@/lib/admin-guard", () => ({ requireAdminBackendToken: jest.fn() }));
jest.mock("@/auth", () => ({ auth: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    publicChart: { findUnique: jest.fn(), deleteMany: jest.fn() },
    publicChartEvent: { create: jest.fn() },
    kundli: { update: jest.fn() },
    $transaction: jest.fn(),
  },
}));

import { requireAdminBackendToken } from "@/lib/admin-guard";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { DELETE } from "./route";

const guard = requireAdminBackendToken as jest.Mock;
const mockedAuth = auth as unknown as jest.Mock;
const findUnique = prisma.publicChart.findUnique as jest.Mock;
const deleteMany = prisma.publicChart.deleteMany as jest.Mock;
const eventCreate = prisma.publicChartEvent.create as jest.Mock;
const transaction = prisma.$transaction as jest.Mock;
const params = { params: Promise.resolve({ id: "public-1" }) };

describe("DELETE /api/admin/public-charts/[id]", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    guard.mockResolvedValue({ token: "admin-token" });
    mockedAuth.mockResolvedValue({ user: { id: "admin-user", role: "ADMIN" } });
    findUnique.mockResolvedValue({ id: "public-1", kundliId: "audit-kundli" });
    deleteMany.mockResolvedValue({ count: 1 });
    transaction.mockImplementation(async (callback: (client: typeof prisma) => unknown) => callback(prisma));
  });

  it("rejects a non-admin guarded request before reading data", async () => {
    guard.mockResolvedValue({ error: new Response(null, { status: 403 }) });
    expect((await DELETE(new NextRequest("http://localhost/api/admin/public-charts/public-1", { method: "DELETE" }), params)).status).toBe(403);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("uses the full request/admin guard and audits a real deletion", async () => {
    const request = new NextRequest("http://localhost/api/admin/public-charts/public-1", { method: "DELETE" });
    const response = await DELETE(request, params);
    expect(response.status).toBe(204);
    expect(guard).toHaveBeenCalledWith(request);
    expect(prisma.kundli.update).toHaveBeenCalledWith({
      where: { id: "audit-kundli" }, data: { publicationGeneration: { increment: 1 } },
    });
    expect(eventCreate).toHaveBeenCalledWith({ data: {
      userId: "admin-user", kundliId: "audit-kundli", action: "ADMIN_UNPUBLISH",
    } });
  });

  it("returns 404 without an event for an unknown or already deleted chart", async () => {
    findUnique.mockResolvedValue(null);
    expect((await DELETE(new NextRequest("http://localhost/api/admin/public-charts/removed-public", { method: "DELETE" }), params)).status).toBe(404);
    expect(eventCreate).not.toHaveBeenCalled();
  });
});
