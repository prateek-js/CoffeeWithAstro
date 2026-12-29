/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { AdminIntegrationSummary } from "@/types/admin";

import { IntegrationManager } from "./IntegrationManager";

const fetchMock = jest.fn();
const writeText = jest.fn();

const integration: AdminIntegrationSummary = {
  id: "integration-1",
  login: "partner_one",
  status: "ENABLED",
  tier: "PREMIUM",
  createdAt: "2026-12-29T10:00:00.000Z",
  grants: [
    {
      id: "grant-1",
      clientId: "client-1",
      scopes: ["agent", "charts:read"],
      createdAt: "2026-12-29T10:01:00.000Z",
      revokedAt: null,
    },
  ],
};

function json(body: unknown, status = 200) {
  return Promise.resolve({
    ok: status < 400,
    status,
    json: async () => body,
  } as Response);
}

function mockInitialList(rows: AdminIntegrationSummary[] = [integration]) {
  fetchMock.mockReturnValueOnce(json({ integrations: rows }));
}

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock as unknown as typeof fetch;
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  writeText.mockResolvedValue(undefined);
});

describe("IntegrationManager", () => {
  it("provisions an account and discloses its temporary password", async () => {
    mockInitialList();
    fetchMock.mockReturnValueOnce(
      json(
        {
          id: "integration-2",
          login: "partner_two",
          temporaryPassword: "provision-secret",
          tier: "PREMIUM",
        },
        201,
      ),
    );
    render(<IntegrationManager />);

    fireEvent.click(await screen.findByRole("button", { name: "Provision integration" }));
    fireEvent.change(screen.getByLabelText("Integration login"), {
      target: { value: "partner_two" },
    });
    fireEvent.change(screen.getByLabelText("Display name"), {
      target: { value: "Partner Two" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create integration" }));

    expect(
      await screen.findByLabelText("Temporary password for partner_two"),
    ).toHaveValue("provision-secret");
    expect(fetchMock).toHaveBeenLastCalledWith("/api/admin/integrations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ login: "partner_two", displayName: "Partner Two" }),
    });
    expect(screen.getByText("partner_two")).toBeInTheDocument();
  });

  it("validates provisioning on submit without disabling the submit button", async () => {
    mockInitialList();
    render(<IntegrationManager />);

    fireEvent.click(await screen.findByRole("button", { name: "Provision integration" }));
    const submit = screen.getByRole("button", { name: "Create integration" });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter an integration login.",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("focuses the login field when opening provisioning", async () => {
    mockInitialList();
    render(<IntegrationManager />);

    fireEvent.click(await screen.findByRole("button", { name: "Provision integration" }));

    expect(screen.getByLabelText("Integration login")).toHaveFocus();
  });

  it("restores the provisioning trigger when cancelling", async () => {
    mockInitialList();
    render(<IntegrationManager />);

    const trigger = await screen.findByRole("button", { name: "Provision integration" });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getByRole("button", { name: "Provision integration" })).toHaveFocus();
  });

  it("resets a password and permits exactly one clipboard copy", async () => {
    mockInitialList();
    fetchMock.mockReturnValueOnce(json({ temporaryPassword: "reset-secret" }));
    render(<IntegrationManager />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Reset password for partner_one" }),
    );
    expect(
      await screen.findByLabelText("Temporary password for partner_one"),
    ).toHaveValue("reset-secret");
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/admin/integrations/integration-1/actions",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_password" }),
      },
    );

    const copyButton = screen.getByRole("button", { name: "Copy password once" });
    fireEvent.click(copyButton);
    fireEvent.click(copyButton);

    await waitFor(() => expect(writeText).toHaveBeenCalledWith("reset-secret"));
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Copy password once" }),
      ).not.toBeInTheDocument(),
    );
    expect(writeText).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss password" }));
    expect(
      screen.queryByLabelText("Temporary password for partner_one"),
    ).not.toBeInTheDocument();
  });

  it("disables and re-enables an integration through exact action bodies", async () => {
    mockInitialList();
    fetchMock.mockReturnValueOnce(json({ status: "ok" }));
    render(<IntegrationManager />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Disable integration for partner_one" }),
    );
    expect(await screen.findByText("DISABLED")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Revoke grant grant-1" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Revoked")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/admin/integrations/integration-1/actions",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_disabled", disabled: true }),
      },
    );

    fetchMock.mockReturnValueOnce(json({ status: "ok" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Enable integration for partner_one" }),
    );
    await waitFor(() =>
      expect(fetchMock).toHaveBeenLastCalledWith(
        "/api/admin/integrations/integration-1/actions",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "set_disabled", disabled: false }),
        },
      ),
    );
    expect(await screen.findByText("ENABLED")).toBeInTheDocument();
  });

  it("revokes a specifically named grant", async () => {
    mockInitialList();
    fetchMock.mockReturnValueOnce(json({ status: "ok" }));
    render(<IntegrationManager />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Revoke grant grant-1" }),
    );

    await waitFor(() =>
      expect(fetchMock).toHaveBeenLastCalledWith(
        "/api/admin/integrations/integration-1/actions",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "revoke_grant", grantId: "grant-1" }),
        },
      ),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Revoke grant grant-1" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Revoked")).toBeInTheDocument();
  });

  it("requires the typed integration login and restores focus around deletion", async () => {
    mockInitialList();
    render(<IntegrationManager />);

    const deleteTrigger = await screen.findByRole("button", {
      name: "Delete integration partner_one",
    });
    fireEvent.click(deleteTrigger);
    const dialog = screen.getByRole("dialog", { name: "Delete partner_one?" });
    const confirmation = screen.getByLabelText("Type partner_one to confirm deletion");
    expect(confirmation).toHaveFocus();

    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(deleteTrigger).toHaveFocus();

    fireEvent.click(deleteTrigger);
    fireEvent.change(screen.getByLabelText("Type partner_one to confirm deletion"), {
      target: { value: "partner_two" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fetchMock.mockReturnValueOnce(json(null, 204));
    fireEvent.change(screen.getByLabelText("Type partner_one to confirm deletion"), {
      target: { value: "partner_one" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenLastCalledWith(
        "/api/admin/integrations/integration-1",
        { method: "DELETE" },
      ),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.queryByText("partner_one")).not.toBeInTheDocument();
      expect(screen.getByLabelText("Search integrations")).toHaveFocus();
    });
  });
});
