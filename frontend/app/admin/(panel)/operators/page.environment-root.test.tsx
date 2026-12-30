/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import { getOperatorPrincipal } from "@/lib/operator-auth";
import { listOperators } from "@/lib/operator-accounts";
import AdminOperatorsPage from "./page";

jest.mock("@/lib/operator-auth", () => ({ getOperatorPrincipal: jest.fn() }));
jest.mock("@/lib/operator-accounts", () => ({
  ...jest.requireActual<typeof import("@/lib/operator-accounts")>("@/lib/operator-accounts"),
  listOperators: jest.fn(),
}));
jest.mock("next/navigation", () => ({
  redirect: jest.fn(),
  useRouter: () => ({ replace: jest.fn() }),
}));

it("keeps the environment root immutable on the initial server-rendered operator data", async () => {
  const createdAt = new Date("2026-12-30T12:00:00.000Z");
  jest.mocked(getOperatorPrincipal).mockResolvedValue({
    status: "authorized",
    principal: { id: "another-admin", role: "ADMIN", kind: "MANAGED_OPERATOR", credentialsVersion: 4 },
  });
  jest.mocked(listOperators).mockResolvedValue([
    {
      id: "environment-root-id", login: "environment.owner", name: "Environment administrator",
      kind: "ADMIN_OPERATOR", environmentManaged: true, status: "ENABLED", createdAt, updatedAt: createdAt,
    },
    {
      id: "ordinary-operator", login: "ordinary.operator", name: "Ordinary operator",
      kind: "ADMIN_OPERATOR", status: "ENABLED", createdAt, updatedAt: createdAt,
    },
  ]);

  render(await AdminOperatorsPage());

  // A production regression that drops this field while mapping server rows
  // would restore reset/disable controls for the root on direct navigation.
  expect(screen.getByText("Managed by environment")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Reset password for environment.owner" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Disable environment.owner" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Reset password for ordinary.operator" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Disable ordinary.operator" })).toBeInTheDocument();
});
