/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import AdminResearchLabPage from "./page";

const chart = { id: "public-1", label: "Chart ADMIN", publishedAt: "2026-12-01T00:00:00Z", captionVersion: 1 };

function response(body: unknown, status = 200): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
}

describe("Admin Research Lab moderation", () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn().mockResolvedValue(response({
      count: 1,
      items: [chart],
      events: [{ action: "PUBLISH", userId: "admin-auditable", kundliId: "audit-k", captionVersion: 1, createdAt: "2026-12-01" }],
    }));
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it("shows the count, neutral items and launch/kill-switch guidance", async () => {
    render(<AdminResearchLabPage />);
    expect(await screen.findByText("Chart ADMIN")).toBeInTheDocument();
    expect(screen.getByText("1 public chart")).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Public chart moderation" })).toBeInTheDocument();
    expect(screen.getByText(/Legal review required before launch/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Feature Flags" })).toHaveAttribute("href", "/admin/feature-flags");
  });

  it("removes an item only after successful moderation", async () => {
    fetchMock.mockImplementation((url: unknown, options?: { method?: string }) => {
      if (options?.method === "DELETE") return Promise.resolve(response({}, 204));
      return Promise.resolve(response({ count: 1, items: [chart], events: [] }));
    });
    const confirmation = jest.fn().mockReturnValue(true);
    Object.assign(window, { confirm: confirmation });
    render(<AdminResearchLabPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Unpublish Chart ADMIN" }));
    expect(confirmation).toHaveBeenCalledWith(expect.stringContaining("Unpublish Chart ADMIN?"));
    await waitFor(() => expect(screen.queryByText("Chart ADMIN")).not.toBeInTheDocument());
    expect(screen.getByText("0 public charts")).toBeInTheDocument();
  });

  it("keeps an item visible and reports a failed deletion", async () => {
    fetchMock.mockImplementation((url: unknown, options?: { method?: string }) => {
      if (options?.method === "DELETE") return Promise.resolve(response({}, 403));
      return Promise.resolve(response({ count: 1, items: [chart], events: [] }));
    });
    render(<AdminResearchLabPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Unpublish Chart ADMIN" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be un-published");
    expect(screen.getByText("Chart ADMIN")).toBeInTheDocument();
  });
});
