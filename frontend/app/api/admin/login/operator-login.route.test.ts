import { jwtVerify } from "jose";
import { metric } from "@vercel/functions";
import { resolveSession } from "@/lib/resolve-session";
import { verifyOperatorCredentials } from "@/lib/operator-auth";
import { OperatorManagementError } from "@/lib/operator-accounts";
import { POST } from "./route";

jest.mock("@/lib/resolve-session", () => ({ resolveSession: jest.fn() }));
jest.mock("@/lib/operator-auth", () => ({ verifyOperatorCredentials: jest.fn() }));
jest.mock("@vercel/functions", () => ({ metric: jest.fn() }));

const mockedResolve = resolveSession as unknown as jest.Mock;
const mockedVerify = verifyOperatorCredentials as unknown as jest.Mock;
const mockedMetric = metric as unknown as jest.Mock;
const SECRET = "task82-operator-login-route-secret";

function makeRequest(body: unknown): Request {
  return new Request("http://localhost/api/admin/login", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  delete process.env.ADMIN_UI_USERNAME;
  process.env.ADMIN_UI_SESSION_SECRET = SECRET;
  mockedResolve.mockResolvedValue(null);
  mockedVerify.mockResolvedValue(null);
});

afterAll(() => {
  delete process.env.ADMIN_UI_SESSION_SECRET;
  delete process.env.ADMIN_UI_USERNAME;
});

test("logs in a managed operator without any Google lookup and retains the 30 minute cookie", async () => {
  mockedResolve.mockRejectedValue(new Error("Google must not be used"));
  mockedVerify.mockResolvedValue({ id: "operator-1", role: "ADMIN", kind: "MANAGED_OPERATOR", credentialsVersion: 3 });
  const response = await POST(makeRequest({ username: "ops.operator", password: "candidate-password" }));
  expect(response.status).toBe(200);
  expect(mockedResolve).not.toHaveBeenCalled();
  const cookie = response.headers.get("set-cookie") ?? "";
  expect(cookie).toContain("admin-ui-session=");
  expect(cookie).toContain("Max-Age=1800");
  expect(cookie).toContain("HttpOnly");
  const value = cookie.split(";")[0].split("=")[1];
  const { payload } = await jwtVerify(value, new TextEncoder().encode(SECRET), { algorithms: ["HS256"] });
  expect(payload).toMatchObject({
    userId: "operator-1", operatorKind: "ADMIN_OPERATOR", operatorCredentialsVersion: 3,
  });
  expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(1800);
  expect(mockedMetric).toHaveBeenCalledWith("admin.operator.login", 1, { outcome: "success" });
  expect(mockedMetric).toHaveBeenCalledWith("admin.operator.login.duration_ms", expect.any(Number), { outcome: "success" });
});

test("unknown managed credentials return a generic denial and no cookie", async () => {
  const response = await POST(makeRequest({ username: "ops.private", password: "wrong" }));
  expect(response.status).toBe(401);
  expect((await response.json()).error).toBe("invalid_credentials");
  expect(response.headers.get("set-cookie")).toBeNull();
  expect(mockedResolve).not.toHaveBeenCalled();
  for (const call of mockedMetric.mock.calls) {
    if (call.length >= 3) expect(Object.keys(call[2])).toEqual(["outcome"]);
  }
});

test("reserved legacy login collisions cannot impersonate an operator", async () => {
  process.env.ADMIN_UI_USERNAME = "ops.operator";
  mockedVerify.mockResolvedValue({ id: "operator-1", role: "ADMIN", kind: "MANAGED_OPERATOR", credentialsVersion: 3 });
  const response = await POST(makeRequest({ username: " Ops.Operator ", password: "candidate-password" }));
  expect(response.status).toBe(401);
  expect((await response.json()).error).toBe("unauthorized");
  expect(mockedVerify).not.toHaveBeenCalled();
  expect(response.headers.get("set-cookie")).toBeNull();
});

test("rejects authority override fields and oversized bodies before identity lookup", async () => {
  const override = await POST(makeRequest({ username: "ops.operator", password: "secret", role: "ADMIN", accountKind: "ADMIN_OPERATOR" }));
  expect(override.status).toBe(422);
  const oversized = await POST(makeRequest({ username: "a".repeat(4200), password: "wrong" }));
  expect(oversized.status).toBe(413);
  expect(mockedVerify).not.toHaveBeenCalled();
});

test("locked attempts get bounded guidance, while provider failures stay unavailable", async () => {
  mockedVerify.mockRejectedValueOnce(new OperatorManagementError("throttled", 429));
  const locked = await POST(makeRequest({ username: "ops.operator", password: "wrong" }));
  expect(locked.status).toBe(429);
  expect(Number(locked.headers.get("retry-after"))).toBeLessThanOrEqual(900);
  expect((await locked.json()).error).toBe("locked");
  mockedVerify.mockRejectedValueOnce(new OperatorManagementError("operator_unavailable", 503));
  const unavailable = await POST(makeRequest({ username: "ops.operator", password: "wrong" }));
  expect(unavailable.status).toBe(503);
  expect((await unavailable.json()).error).toBe("operator_unavailable");
  expect(unavailable.headers.get("set-cookie")).toBeNull();
});
