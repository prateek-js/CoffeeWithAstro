import { NextRequest } from "next/server";

import { getOperatorPrincipal } from "@/lib/operator-auth";
import { resetOperatorPassword, setOperatorDisabled, OperatorManagementError } from "@/lib/operator-accounts";
import { POST } from "./route";

jest.mock("@/lib/operator-auth", () => ({ getOperatorPrincipal: jest.fn() }));
jest.mock("@/lib/operator-accounts", () => ({
  ...jest.requireActual<typeof import("@/lib/operator-accounts")>("@/lib/operator-accounts"),
  resetOperatorPassword: jest.fn(),
  setOperatorDisabled: jest.fn(),
}));

const principal = getOperatorPrincipal as unknown as jest.Mock;
const reset = resetOperatorPassword as unknown as jest.Mock;
const disable = setOperatorDisabled as unknown as jest.Mock;

function request(action: Record<string, unknown>): NextRequest {
  return new NextRequest("http://localhost:3000/api/admin/operators/operator-1/actions", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(action),
  });
}

function context(id = "operator-1") {
  return { params: Promise.resolve({ id }) };
}

beforeEach(() => {
  jest.resetAllMocks();
  principal.mockResolvedValue({
    status: "authorized",
    principal: { id: "actor-1", role: "ADMIN", kind: "MANAGED_OPERATOR", credentialsVersion: 4 },
  });
  reset.mockResolvedValue({ temporaryPassword: "reset-test-stub" });
  disable.mockResolvedValue(undefined);
});

it("resets a password once and uses the current actor credentials version", async () => {
  const response = await POST(request({ action: "reset_password" }), context());
  expect(response.status).toBe(200);
  expect(reset).toHaveBeenCalledWith("actor-1", "operator-1", { actorCredentialsVersion: 4, actorKind: "MANAGED_OPERATOR" });
  expect(await response.json()).toEqual({ temporaryPassword: "reset-test-stub" });
  expect(response.headers.get("cache-control")).toContain("no-store");
});

it("allows another operator to be disabled and re-enabled, recording outcomes", async () => {
  const disabled = await POST(request({ action: "set_disabled", disabled: true }), context());
  expect(disabled.status).toBe(200);
  expect(await disabled.json()).toEqual({ disabled: true });
  expect(disable).toHaveBeenLastCalledWith("actor-1", "operator-1", true, { actorCredentialsVersion: 4, actorKind: "MANAGED_OPERATOR" });
  await POST(request({ action: "set_disabled", disabled: false }), context());
  expect(disable).toHaveBeenLastCalledWith("actor-1", "operator-1", false, { actorCredentialsVersion: 4, actorKind: "MANAGED_OPERATOR" });
});

it("delegates ordinary self-disable to the service without weakening its rejection", async () => {
  disable.mockRejectedValueOnce(new OperatorManagementError("self_disable", 409));
  const response = await POST(request({ action: "set_disabled", disabled: true }), context("actor-1"));
  expect(response.status).toBe(409);
  expect((await response.json()).error).toBe("self_disable");
  expect(disable).toHaveBeenCalledWith("actor-1", "actor-1", true, {
    actorCredentialsVersion: 4, actorKind: "MANAGED_OPERATOR",
  });
});

it("classifies a root's own disable through the immutable-target fence", async () => {
  principal.mockResolvedValue({
    status: "authorized",
    principal: { id: "environment-root-id", role: "ADMIN", kind: "ENVIRONMENT_ADMIN", credentialsVersion: 1 },
  });
  disable.mockRejectedValueOnce(new OperatorManagementError("environment_managed", 409));
  const response = await POST(request({ action: "set_disabled", disabled: true }), context("environment-root-id"));
  expect(response.status).toBe(409);
  expect((await response.json()).error).toBe("environment_managed");
  expect(disable).toHaveBeenCalledWith("environment-root-id", "environment-root-id", true, {
    actorCredentialsVersion: 1, actorKind: "ENVIRONMENT_ADMIN",
  });
});

it.each([
  { action: "delete" },
  { action: "set_disabled" },
  { action: "set_disabled", disabled: "false" },
  { action: "reset_password", role: "ADMIN" },
  { action: "set_disabled", disabled: true, actorUserId: "other-admin" },
])("rejects unknown, malformed, or authority-overriding actions: %p", async (body) => {
  const response = await POST(request(body), context());
  expect(response.status).toBe(422);
  expect(reset).not.toHaveBeenCalled();
  expect(disable).not.toHaveBeenCalled();
});

it("maps missing targets, self-disable and provider failures without secrets", async () => {
  reset.mockRejectedValueOnce(new OperatorManagementError("operator_not_found", 404));
  const notFound = await POST(request({ action: "reset_password" }), context());
  expect(notFound.status).toBe(404);
  disable.mockRejectedValueOnce(new OperatorManagementError("operator_unavailable", 503));
  const response = await POST(request({ action: "set_disabled", disabled: true }), context());
  expect(response.status).toBe(503);
  const text = JSON.stringify(await response.json());
  expect(text).toContain("operator_unavailable");
  expect(text).not.toContain("password");
  expect(text).not.toContain("stack");
});

it("returns 401 for a missing actor and rejects foreign origins before authorization", async () => {
  principal.mockResolvedValueOnce({ status: "unauthenticated" });
  expect((await POST(request({ action: "reset_password" }), context())).status).toBe(401);
  const foreign = new NextRequest("http://localhost:3000/api/admin/operators/operator-1/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://foreign.example.invalid" },
    body: JSON.stringify({ action: "set_disabled", disabled: true }),
  });
  const response = await POST(foreign, context());
  expect(response.status).toBe(403);
  expect(disable).not.toHaveBeenCalled();
});
