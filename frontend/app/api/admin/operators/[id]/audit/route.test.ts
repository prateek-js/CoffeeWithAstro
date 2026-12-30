import { NextRequest } from "next/server";

import { getOperatorPrincipal } from "@/lib/operator-auth";
import { listOperatorAudit, OperatorManagementError } from "@/lib/operator-accounts";
import { GET } from "./route";

jest.mock("@/lib/operator-auth", () => ({ getOperatorPrincipal: jest.fn() }));
jest.mock("@/lib/operator-accounts", () => ({
  ...jest.requireActual<typeof import("@/lib/operator-accounts")>("@/lib/operator-accounts"),
  listOperatorAudit: jest.fn(),
}));

const principal = getOperatorPrincipal as unknown as jest.Mock;
const list = listOperatorAudit as unknown as jest.Mock;

function context(id = "operator-1") {
  return { params: Promise.resolve({ id }) };
}

beforeEach(() => {
  jest.clearAllMocks();
  principal.mockResolvedValue({
    status: "authorized",
    principal: { id: "actor-1", role: "ADMIN", kind: "MANAGED_OPERATOR", credentialsVersion: 2 },
  });
  list.mockResolvedValue([]);
});

it("returns bounded safe audit metadata in reverse chronological order", async () => {
  const first = new Date("2026-12-30T12:00:00.123Z");
  const second = new Date("2026-12-30T11:00:00.000Z");
  list.mockResolvedValue([
    { id: "audit-2", actorUserId: "actor-1", targetOperatorId: "operator-1", action: "operator.password_reset", outcome: "SUCCESS", createdAt: first },
    { id: "audit-1", actorUserId: "actor-1", targetOperatorId: "operator-1", action: "operator.provisioned", outcome: "SUCCESS", createdAt: second },
  ]);
  const response = await GET(new NextRequest("http://localhost:3000/api/admin/operators/operator-1/audit"), context());
  expect(response.status).toBe(200);
  expect(list).toHaveBeenCalledWith("operator-1", {});
  expect(await response.json()).toEqual({ events: [
    { id: "audit-2", actorUserId: "actor-1", targetOperatorId: "operator-1", action: "operator.password_reset", outcome: "SUCCESS", createdAt: first.toISOString() },
    { id: "audit-1", actorUserId: "actor-1", targetOperatorId: "operator-1", action: "operator.provisioned", outcome: "SUCCESS", createdAt: second.toISOString() },
  ] });
});

it("does not expose target credentials, raw login or provider error details", async () => {
  list.mockRejectedValue(new OperatorManagementError("operator_not_found", 404));
  const missing = await GET(new NextRequest("http://localhost:3000/api/admin/operators/missing/audit"), context("missing"));
  expect(missing.status).toBe(404);
  expect(JSON.stringify(await missing.json())).not.toContain("password");
  principal.mockResolvedValueOnce({ status: "unauthenticated" });
  expect((await GET(new NextRequest("http://localhost:3000/api/admin/operators/operator-1/audit"), context())).status).toBe(401);
  list.mockRejectedValueOnce(new OperatorManagementError("operator_unavailable", 503));
  expect((await GET(new NextRequest("http://localhost:3000/api/admin/operators/operator-1/audit"), context())).status).toBe(503);
});
