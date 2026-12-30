/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { AdminOperatorSummary } from "@/types/admin";
import { OperatorManager } from "./OperatorManager";

function row(id: string, login: string, status: "ENABLED" | "DISABLED" = "ENABLED"): AdminOperatorSummary {
  return {
    id, login, name: login === "ops.one" ? "Operator One" : "Operator Two", kind: "ADMIN_OPERATOR",
    status, createdAt: "2026-12-30T10:00:00.000Z", updatedAt: "2026-12-30T11:00:00.000Z",
  };
}

function response(data: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  } as Response;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolver) => { resolve = resolver; });
  return { promise, resolve };
}

const replace = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

beforeEach(() => {
  jest.clearAllMocks();
});

it("searches and filters without losing the table frame or actor boundaries", async () => {
  const user = userEvent.setup();
  render(<OperatorManager initialOperators={[row("one", "ops.one"), row("two", "ops.two", "DISABLED")]} currentActorId="one" />);
  expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Disable ops.one" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Enable ops.two" })).toBeInTheDocument();
  await user.type(screen.getByLabelText("Search operators"), "missing.name");
  expect(await screen.findByText("No operators match the current filters.")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Clear filters" }));
  expect(screen.getByText("ops.one")).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText("Filter by status"), "DISABLED");
  expect(screen.queryByText("ops.one")).not.toBeInTheDocument();
  expect(screen.getByText("ops.two")).toBeInTheDocument();
  (document.activeElement as HTMLElement | null)?.blur();
  await user.keyboard("/");
  expect(screen.getByLabelText("Search operators")).toHaveFocus();
});

it("test_operator_management_ui_covers_lifecycle_without_secret_leaks", async () => {
  const user = userEvent.setup();
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(global.navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  let operators: AdminOperatorSummary[] = [];
  let provisionCalls = 0;
  const firstResponse = deferred<Response>();
  const fetchMock = (jest.fn() as jest.MockedFunction<typeof fetch>).mockImplementation(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url === "/api/admin/operators" && method === "POST") {
      provisionCalls += 1;
      const body = JSON.parse(String(init?.body));
      const login = body.login.trim().toLowerCase();
      const created = row(`operator-${provisionCalls}`, login);
      operators = [...operators, created];
      const payload = { id: created.id, login, temporaryPassword: provisionCalls === 1 ? "new-credential-one" : "new-credential-two" };
      if (provisionCalls === 1) return firstResponse.promise;
      return response(payload);
    }
    if (url === "/api/admin/operators") {
      return response({ operators, currentActorId: "other-operator" });
    }
    throw new Error(`Unexpected request: ${method} ${url}`);
  });
  Object.defineProperty(global, "fetch", { configurable: true, writable: true, value: fetchMock });
  render(<OperatorManager initialOperators={operators} currentActorId="other-operator" />);
  for (const login of ["Ops.One", "ops.two"]) {
    await user.click(screen.getByRole("button", { name: "Provision operator" }));
    const loginInput = screen.getByLabelText("Operator login");
    expect(loginInput).toHaveFocus();
    await user.type(loginInput, ` ${login} `);
    const submit = screen.getByRole("button", { name: "Create operator" });
    await user.dblClick(submit);
    if (provisionCalls === 1) {
      expect(screen.getByRole("button", { name: "Provisioning…" })).toBeDisabled();
      firstResponse.resolve(response({ id: "operator-1", login: "ops.one", temporaryPassword: "new-credential-one" }));
    }
    expect(await screen.findByLabelText("One-time password")).toHaveValue(`new-credential-${provisionCalls === 1 ? "one" : "two"}`);
    await user.click(screen.getByRole("button", { name: "Close and discard credentials" }));
  }
  expect(provisionCalls).toBe(2);
  expect(operators.map((operator) => operator.login)).toEqual(["ops.one", "ops.two"]);

  const resetDelay = deferred<Response>();
  const actionMock = (jest.fn() as jest.MockedFunction<typeof fetch>).mockImplementation(async (input, init) => {
    const url = String(input);
    if (url === "/api/admin/operators") return response({ operators, currentActorId: "other-operator" });
    if (url.endsWith("/actions")) {
      expect(JSON.parse(String(init?.body))).toEqual({ action: "reset_password" });
      return resetDelay.promise;
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  Object.defineProperty(global, "fetch", { configurable: true, writable: true, value: actionMock });
  await user.click(screen.getByRole("button", { name: "Reset password for ops.one" }));
  expect(screen.getByRole("dialog", { name: "Reset password for ops.one" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Confirm password reset" }));
  await user.dblClick(screen.getByRole("button", { name: "Reset password for ops.one" }));
  expect(actionMock.mock.calls.filter(([url]) => String(url).endsWith("/actions"))).toHaveLength(1);
  resetDelay.resolve(response({ temporaryPassword: "rotated-credential" }));
  expect(await screen.findByLabelText("One-time password")).toHaveValue("rotated-credential");
  await user.dblClick(screen.getByRole("button", { name: "Copy password once" }));
  expect(writeText).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole("button", { name: "Refresh list" }));
  expect(screen.queryByLabelText("One-time password")).not.toBeInTheDocument();
});

it("preserves operator state on failure and restores focus after disabling", async () => {
  const user = userEvent.setup();
  let failOnce = true;
  let currentOperator = row("one", "ops.one");
  const actionMock = (jest.fn() as jest.MockedFunction<typeof fetch>).mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith("/actions")) {
      if (failOnce) {
        failOnce = false;
        return response({ error: "operator_unavailable", message: "Temporarily unavailable" }, 503);
      }
      currentOperator = { ...currentOperator, status: "DISABLED" };
      return response({ disabled: true });
    }
    return response({ operators: [currentOperator], currentActorId: "other" });
  });
  Object.defineProperty(global, "fetch", { configurable: true, writable: true, value: actionMock });
  render(<OperatorManager initialOperators={[row("one", "ops.one")]} currentActorId="other" />);
  const disable = screen.getByRole("button", { name: "Disable ops.one" });
  await user.click(disable);
  expect(screen.getByRole("dialog")).toHaveTextContent("invalidates active sessions");
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(disable).toHaveFocus();
  await user.click(disable);
  await user.click(screen.getByRole("button", { name: "Disable operator" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Try again");
  expect(screen.getByRole("cell", { name: "Enabled" })).toBeInTheDocument();
  await user.click(disable);
  await user.click(screen.getByRole("button", { name: "Disable operator" }));
  expect(await screen.findByRole("cell", { name: "Disabled" })).toBeInTheDocument();
});

it("renders bounded audit facts without credentials and recovers from an audit failure", async () => {
  const user = userEvent.setup();
  let succeed = false;
  const fetchMock = (jest.fn() as jest.MockedFunction<typeof fetch>).mockImplementation(async () => succeed
    ? response({ events: [{ id: "audit-1", actorUserId: "actor-1", targetOperatorId: "one", action: "operator.provisioned", outcome: "SUCCESS", createdAt: "2026-12-30T12:00:00.000Z" }] })
    : response({ error: "operator_not_found" }, 404));
  Object.defineProperty(global, "fetch", { configurable: true, writable: true, value: fetchMock });
  render(<OperatorManager initialOperators={[row("one", "ops.one")]} currentActorId="other" />);
  await user.click(screen.getByRole("button", { name: "Show history for ops.one" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Audit history is unavailable");
  succeed = true;
  await user.click(screen.getByRole("button", { name: "Retry audit" }));
  expect(await screen.findByText("operator.provisioned")).toBeInTheDocument();
  expect(screen.getByText("actor-1")).toBeInTheDocument();
  expect(screen.getByText("2026-12-30 12:00:00.000 UTC")).toBeInTheDocument();
  expect(screen.queryByText(/temporaryPassword|operatorPasswordHash/i)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Close audit history" })).toHaveFocus();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(screen.getByRole("button", { name: "Show history for ops.one" })).toHaveFocus();
});

it("marks the environment root as immutable without hiding ordinary controls", () => {
  const environmentRoot: AdminOperatorSummary & { environmentManaged?: true } = {
    ...row("environment-root-id", "root.admin"), name: "Environment administrator", environmentManaged: true,
  };
  render(<OperatorManager initialOperators={[
    environmentRoot, row("ordinary-operator", "ordinary.operator"),
  ]} currentActorId="another-admin" />);
  expect(screen.getByText("Managed by environment")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Reset password for root.admin" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Disable root.admin" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Reset password for ordinary.operator" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Disable ordinary.operator" })).toBeInTheDocument();
});

it("keeps a self-reset password available until it is deliberately discarded", async () => {
  const user = userEvent.setup();
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(global.navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  const fetchMock = (jest.fn() as jest.MockedFunction<typeof fetch>).mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.endsWith("/actions")) {
      expect(JSON.parse(String(init?.body))).toEqual({ action: "reset_password" });
      return response({ temporaryPassword: "self-reset-credential" });
    }
    if (url === "/api/admin/operators") return response({ error: "unauthorized" }, 401);
    throw new Error(`Unexpected request: ${url}`);
  });
  Object.defineProperty(global, "fetch", { configurable: true, writable: true, value: fetchMock });
  render(<OperatorManager initialOperators={[row("one", "ops.one")]} currentActorId="one" />);

  await user.click(screen.getByRole("button", { name: "Reset password for ops.one" }));
  await user.click(screen.getByRole("button", { name: "Confirm password reset" }));
  expect(await screen.findByLabelText("One-time password")).toHaveValue("self-reset-credential");
  expect(replace).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Copy password once" }));
  expect(writeText).toHaveBeenCalledTimes(1);

  await user.click(screen.getByRole("button", { name: "Close and discard credentials" }));
  expect(replace).toHaveBeenCalledWith("/admin/login");
  expect(replace).toHaveBeenCalledTimes(1);
});

it("keeps a provisioned password available when the actor is revoked", async () => {
  const user = userEvent.setup();
  const fetchMock = (jest.fn() as jest.MockedFunction<typeof fetch>).mockImplementation(async (input, init) => {
    const url = String(input);
    if (url === "/api/admin/operators" && init?.method === "POST") {
      return response({ id: "operator-two", login: "ops.two", temporaryPassword: "provisioned-credential" }, 201);
    }
    if (url === "/api/admin/operators") return response({ error: "unauthorized" }, 401);
    throw new Error(`Unexpected request: ${url}`);
  });
  Object.defineProperty(global, "fetch", { configurable: true, writable: true, value: fetchMock });
  render(<OperatorManager initialOperators={[]} currentActorId="other-operator" />);

  await user.click(screen.getByRole("button", { name: "Provision operator" }));
  await user.type(screen.getByLabelText("Operator login"), "ops.two");
  await user.click(screen.getByRole("button", { name: "Create operator" }));
  expect(await screen.findByLabelText("One-time password")).toHaveValue("provisioned-credential");
  expect(replace).not.toHaveBeenCalled();

  await user.click(screen.getByRole("button", { name: "Close and discard credentials" }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin/login"));
});
