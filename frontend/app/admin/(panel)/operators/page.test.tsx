import { renderToStaticMarkup } from "react-dom/server";
import { redirect } from "next/navigation";

import { getOperatorPrincipal } from "@/lib/operator-auth";
import { listOperators } from "@/lib/operator-accounts";
import AdminOperatorsPage from "./page";

jest.mock("@/lib/operator-auth", () => ({ getOperatorPrincipal: jest.fn() }));
jest.mock("@/lib/operator-accounts", () => ({
  ...jest.requireActual<typeof import("@/lib/operator-accounts")>("@/lib/operator-accounts"),
  listOperators: jest.fn(),
}));
jest.mock("next/navigation", () => ({
  redirect: jest.fn((destination: string): never => { throw new Error(destination); }),
}));
jest.mock("@/components/admin/OperatorManager", () => ({
  OperatorManager: (props: unknown) => <pre>{JSON.stringify(props)}</pre>,
}));

const principal = getOperatorPrincipal as unknown as jest.Mock;
const list = listOperators as unknown as jest.Mock;
const redirectMock = redirect as unknown as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  principal.mockResolvedValue({
    status: "authorized",
    principal: { id: "operator-1", role: "ADMIN", kind: "MANAGED_OPERATOR", credentialsVersion: 4 },
  });
  list.mockResolvedValue([]);
});

it("uses the live actor and serializes only safe operator fields", async () => {
  const timestamp = new Date("2026-12-30T12:00:00.000Z");
  list.mockResolvedValue([
    {
      id: "target-1", login: "ops.target", name: "Target", kind: "ADMIN_OPERATOR",
      status: "ENABLED", createdAt: timestamp, updatedAt: timestamp,
      operatorPasswordHash: "ui-hidden-sentinel", operatorCredentialsVersion: 8,
    },
  ]);
  const html = renderToStaticMarkup(await AdminOperatorsPage());
  expect(html).toContain("operator-1");
  expect(html).toContain("ops.target");
  expect(html).toContain(timestamp.toISOString());
  expect(html).not.toContain("ui-hidden-sentinel");
  expect(html).not.toContain("operatorPasswordHash");
  expect(html).not.toContain("operatorCredentialsVersion");
  expect(list).toHaveBeenCalledTimes(1);
});

it("denies the page before any metadata read for unauthenticated or forbidden callers", async () => {
  principal.mockResolvedValueOnce({ status: "unauthenticated" });
  await expect(AdminOperatorsPage()).rejects.toThrow("/admin/login");
  principal.mockResolvedValueOnce({ status: "forbidden" });
  await expect(AdminOperatorsPage()).rejects.toThrow("/dashboard");
  expect(list).not.toHaveBeenCalled();
});
