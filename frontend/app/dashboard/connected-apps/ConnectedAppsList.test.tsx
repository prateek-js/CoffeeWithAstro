/**
 * @jest-environment jsdom
 */
/**
 * Client-side tests for the Connected apps list (TASK-053, Phase 2):
 * rendering of grants in plain words, empty state, and the revoke flow —
 * confirm prompt, DELETE /api/oauth/grants?id=… with the row removed on
 * success, row retained with an error message on failure.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { ConnectedAppsList, type ConnectedAppGrant } from "./ConnectedAppsList";

const GRANTS: ConnectedAppGrant[] = [
  {
    id: "grant-1",
    clientName: "Claude Desktop",
    scopes: [
      { scope: "chat", description: "Ask the AI astrologer questions on your behalf" },
      { scope: "charts:read", description: "See the birth charts you have saved" },
    ],
    dailyCreditCap: null,
    connectedAt: "2026-11-01T00:00:00.000Z",
  },
  {
    id: "grant-2",
    clientName: "CLI tool",
    scopes: [{ scope: "chat", description: "Ask the AI astrologer questions on your behalf" }],
    dailyCreditCap: 25,
    connectedAt: "2026-11-02T00:00:00.000Z",
  },
];

describe("ConnectedAppsList", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ revoked: true }) });
    global.fetch = mockedFetch as unknown as typeof fetch;
    window.confirm = jest.fn(() => true);
  });

  it("renders each connected app with client name, plain-word scopes, and cap", () => {
    render(<ConnectedAppsList initialGrants={GRANTS} />);

    expect(screen.getByText("Claude Desktop")).toBeInTheDocument();
    expect(screen.getByText("CLI tool")).toBeInTheDocument();
    expect(screen.getAllByText("Ask the AI astrologer questions on your behalf").length).toBe(2);
    expect(screen.getByText("See the birth charts you have saved")).toBeInTheDocument();
    expect(screen.getByText("Daily credit cap: standard limit applies")).toBeInTheDocument();
    expect(screen.getByText("Daily credit cap: 25")).toBeInTheDocument();
    expect(screen.getAllByTestId("connected-app-row")).toHaveLength(2);
  });

  it("shows the empty state when there are no grants", () => {
    render(<ConnectedAppsList initialGrants={[]} />);
    expect(screen.getByText("No connected apps yet")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /revoke/i })).not.toBeInTheDocument();
  });

  it("revoke calls DELETE with the grant id and removes the row on success", async () => {
    render(<ConnectedAppsList initialGrants={[GRANTS[0]]} />);

    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));

    await waitFor(() => {
      expect(mockedFetch).toHaveBeenCalledWith(
        "/api/oauth/grants?id=grant-1",
        expect.objectContaining({ method: "DELETE" }),
      );
    });
    await waitFor(() => {
      expect(screen.queryByTestId("connected-app-row")).not.toBeInTheDocument();
    });
  });

  it("keeps the row and shows an error when the revoke fails", async () => {
    mockedFetch = jest.fn().mockResolvedValue({ ok: false, status: 404 });
    global.fetch = mockedFetch as unknown as typeof fetch;

    render(<ConnectedAppsList initialGrants={[GRANTS[0]]} />);
    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));

    await waitFor(() => {
      expect(screen.getByText("Couldn't revoke access. Please try again.")).toBeInTheDocument();
    });
    expect(screen.getByTestId("connected-app-row")).toBeInTheDocument();
  });

  it("does not revoke when the confirm dialog is dismissed", async () => {
    window.confirm = jest.fn(() => false);

    render(<ConnectedAppsList initialGrants={[GRANTS[0]]} />);
    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));

    expect(mockedFetch).not.toHaveBeenCalled();
  });
});
