/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import AdminIntegrationsPage from "./page";

const fetchMock = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock as unknown as typeof fetch;
  fetchMock.mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ integrations: [] }),
  } as Response);
});

describe("AdminIntegrationsPage", () => {
  it("renders the integration management surface", async () => {
    render(<AdminIntegrationsPage />);

    expect(
      await screen.findByRole("heading", { name: "Integrations" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("No integrations yet.")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/admin/integrations");
  });
});
