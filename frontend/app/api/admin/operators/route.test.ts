import { NextRequest } from "next/server";
import { metric } from "@vercel/functions";

import { getOperatorPrincipal } from "@/lib/operator-auth";
import {
  listOperatorAudit,
  listOperators,
  provisionOperator,
  OperatorManagementError,
} from "@/lib/operator-accounts";
import { GET, POST } from "./route";

jest.mock("@/lib/operator-auth", () => ({ getOperatorPrincipal: jest.fn() }));
jest.mock("@/lib/operator-accounts", () => ({
  ...jest.requireActual<typeof import("@/lib/operator-accounts")>("@/lib/operator-accounts"),
  listOperators: jest.fn(),
  provisionOperator: jest.fn(),
  resetOperatorPassword: jest.fn(),
  setOperatorDisabled: jest.fn(),
  listOperatorAudit: jest.fn(),
}));
jest.mock("@vercel/functions", () => ({ metric: jest.fn() }));

const principal = getOperatorPrincipal as unknown as jest.Mock;
const provision = provisionOperator as unknown as jest.Mock;
const managed = { id: "actor-1", role: "ADMIN", kind: "MANAGED_OPERATOR", credentialsVersion: 2 };
const legacy = { id: "legacy-actor", role: "ADMIN", kind: "LEGACY_GOOGLE", credentialsVersion: null };

function request(body: unknown): NextRequest {
  return new NextRequest("http://localhost:3000/api/admin/operators", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  principal.mockResolvedValue({ status: "authorized", principal: managed });
  (listOperators as unknown as jest.Mock).mockResolvedValue([]);
  provision.mockResolvedValue({
    id: "operator-1", login: "ops.new", temporaryPassword: "temporary-test-stub",
  });
  (listOperatorAudit as unknown as jest.Mock).mockResolvedValue([]);
});

it("returns only safe operator metadata and the current actor", async () => {
  const createdAt = new Date("2026-12-30T10:00:00.000Z");
  (listOperators as unknown as jest.Mock).mockResolvedValue([
    { id: "operator-1", login: "ops.one", name: "Operator One", kind: "ADMIN_OPERATOR", status: "ENABLED", createdAt, updatedAt: createdAt },
  ]);
  const response = await GET();
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.currentActorId).toBe("actor-1");
  expect(body.operators).toHaveLength(1);
  expect(body.operators[0]).toEqual({
    id: "operator-1", login: "ops.one", name: "Operator One", kind: "ADMIN_OPERATOR",
    status: "ENABLED", createdAt: createdAt.toISOString(), updatedAt: createdAt.toISOString(),
  });
  expect(JSON.stringify(body)).not.toContain("password");
  expect(JSON.stringify(body)).not.toContain("operatorCredentialsVersion");
  expect(response.headers.get("cache-control")).toContain("no-store");
});

it("maps missing and insufficient privileges without listing identities", async () => {
  principal.mockResolvedValueOnce({ status: "unauthenticated" });
  expect((await GET()).status).toBe(401);
  principal.mockResolvedValueOnce({ status: "forbidden" });
  expect((await GET()).status).toBe(403);
  expect(listOperators).not.toHaveBeenCalled();
});

it("provisions for the resolved managed actor, not request-supplied authority", async () => {
  const response = await POST(request({ login: " Ops.New ", displayName: "Ops New" }));
  expect(response.status).toBe(201);
  expect(provision).toHaveBeenCalledWith("actor-1", {
    login: " Ops.New ", displayName: "Ops New",
  }, { actorCredentialsVersion: 2, actorKind: "MANAGED_OPERATOR" });
  const body = await response.json();
  expect(body).toEqual({ id: "operator-1", login: "ops.new", temporaryPassword: "temporary-test-stub" });
  expect(metric).toHaveBeenCalledWith("admin.operator.management", 1, { action: "provision", outcome: "success" });
});

it("keeps legacy Google actors and uses their stable actor identity", async () => {
  principal.mockResolvedValue({ status: "authorized", principal: legacy });
  const response = await POST(request({ login: "ops.legacy" }));
  expect(response.status).toBe(201);
  expect(provision).toHaveBeenCalledWith("legacy-actor", { login: "ops.legacy" }, { actorCredentialsVersion: null, actorKind: "LEGACY_GOOGLE" });
});

it.each([
  { login: "ops.one", password: "chosen" },
  { login: "ops.one", role: "ADMIN" },
  { login: "ops.one", accountKind: "ADMIN_OPERATOR" },
  { login: "ops.one", actorUserId: "another-admin" },
  { login: "ops.one", operatorCredentialsVersion: 99 },
  { login: "ops.one", grantScopes: ["admin"] },
])("rejects an authority or password field: %p", async (body) => {
  const response = await POST(request(body));
  expect(response.status).toBe(422);
  expect(provision).not.toHaveBeenCalled();
});

it("limits bodies and reports duplicate and provider failures safely", async () => {
  const large = await POST(request({ login: "a".repeat(4200) }));
  expect(large.status).toBe(413);
  provision.mockRejectedValueOnce(new OperatorManagementError("login_taken", 409));
  const duplicate = await POST(request({ login: "ops.duplicate" }));
  expect(duplicate.status).toBe(409);
  expect((await duplicate.json()).error).toBe("login_taken");
  provision.mockRejectedValueOnce(new OperatorManagementError("operator_unavailable", 503));
  const unavailable = await POST(request({ login: "ops.valid" }));
  expect(unavailable.status).toBe(503);
  expect((await unavailable.json()).error).toBe("operator_unavailable");
});
