/**
 * @jest-environment jsdom
 */
/**
 * Component tests for the admin users page's TASK-055 profile switcher:
 * the new Profile column renders a select per row, PATCHes
 * `/api/admin/users/[id]/profile` on change, applies the response to the
 * row, surfaces failures, and shows the live profile-pages legend.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import AdminUsersPage from "./page";

const USERS = [
  {
    id: "user-1",
    email: "general@example.com",
    role: "USER",
    profileType: "GENERAL",
    tier: "FREE",
  },
  {
    id: "user-2",
    email: "astro@example.com",
    role: "USER",
    profileType: "ASTROLOGER",
    tier: "PREMIUM",
  },
];

/** One overridden page (/dashboard/chart → both), one overridden tool (synastry → general), one default. */
const LEGEND = [
  {
    key: "/dashboard/chart",
    href: "/dashboard/chart",
    label: "Birth Chart",
    description: "Full chart reader.",
    defaultAudience: "astrologer",
    audience: "both",
    overridden: true,
  },
  {
    key: "synastry",
    href: "/dashboard/kundlis/[id]/synastry",
    label: "Chart tool: synastry",
    description: "Per-kundli synastry page.",
    defaultAudience: "astrologer",
    audience: "general",
    overridden: true,
  },
  {
    key: "/dashboard/dream",
    href: "/dashboard/dream",
    label: "Dream Oracle",
    description: "Swapna Prasna dream interpretation.",
    defaultAudience: "both",
    audience: "both",
    overridden: false,
  },
];

describe("AdminUsersPage profile switcher (TASK-055)", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn();
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("renders a Profile select per user with their current value", async () => {
    mockedFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/admin/profile-pages") {
        return Promise.resolve({ ok: true, json: async () => ({ pages: LEGEND }) });
      }
      return Promise.resolve({ ok: true, json: async () => USERS });
    });

    render(<AdminUsersPage />);

    const generalSelect = await screen.findByTestId("profile-select-general@example.com");
    expect(generalSelect).toHaveValue("GENERAL");
    expect(screen.getByTestId("profile-select-astro@example.com")).toHaveValue("ASTROLOGER");
  });

  it("PATCHes the profile route and applies the change to the row", async () => {
    mockedFetch.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/admin/users/user-1/profile") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ id: "user-1", email: "general@example.com", profileType: "ASTROLOGER" }),
        });
      }
      if (url === "/api/admin/profile-pages") {
        return Promise.resolve({ ok: true, json: async () => ({ pages: LEGEND }) });
      }
      return Promise.resolve({ ok: true, json: async () => USERS });
    });

    render(<AdminUsersPage />);

    fireEvent.change(
      await screen.findByTestId("profile-select-general@example.com"),
      { target: { value: "ASTROLOGER" } },
    );

    await waitFor(() =>
      expect(mockedFetch).toHaveBeenCalledWith("/api/admin/users/user-1/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile: "ASTROLOGER" }),
      }),
    );
    // The row's state update lands on the re-render after the PATCH resolves.
    await waitFor(() =>
      expect(screen.getByTestId("profile-select-general@example.com")).toHaveValue("ASTROLOGER"),
    );
  });

  it("keeps the row value and shows an error when the PATCH fails", async () => {
    mockedFetch.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/admin/users/user-1/profile") {
        return Promise.resolve({ ok: false });
      }
      if (url === "/api/admin/profile-pages") {
        return Promise.resolve({ ok: true, json: async () => ({ pages: LEGEND }) });
      }
      return Promise.resolve({ ok: true, json: async () => USERS });
    });

    render(<AdminUsersPage />);

    const select = await screen.findByTestId("profile-select-general@example.com");
    fireEvent.change(select, { target: { value: "ASTROLOGER" } });

    expect(
      await screen.findByText("Failed to update experience profile."),
    ).toBeInTheDocument();
    expect(select).toHaveValue("GENERAL");
  });

  it("shows the live profile-pages legend from the registry", async () => {
    mockedFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/admin/profile-pages") {
        return Promise.resolve({ ok: true, json: async () => ({ pages: LEGEND }) });
      }
      return Promise.resolve({ ok: true, json: async () => USERS });
    });

    render(<AdminUsersPage />);

    expect(await screen.findByTestId("profile-pages-legend")).toBeInTheDocument();
    // The legend renders one select per registered page/tool, with the
    // effective audience (override or default) as its value.
    expect(screen.getByTestId("legend-select-/dashboard/chart")).toHaveValue("both");
    expect(screen.getByTestId("legend-select-synastry")).toHaveValue("general");
    expect(screen.getByTestId("legend-select-/dashboard/dream")).toHaveValue("both");
    // Only overridden rows offer the Reset affordance.
    expect(screen.queryByTestId("legend-reset-/dashboard/dream")).not.toBeInTheDocument();
    expect(screen.getByTestId("legend-reset-/dashboard/chart")).toBeInTheDocument();
  });

  it("PATCHes a legend change and applies the response to the row", async () => {
    mockedFetch.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/admin/profile-pages" && init?.method === "PATCH") {
        return Promise.resolve({ ok: true, json: async () => ({ key: "synastry" }) });
      }
      if (url === "/api/admin/profile-pages") {
        return Promise.resolve({ ok: true, json: async () => ({ pages: LEGEND }) });
      }
      return Promise.resolve({ ok: true, json: async () => USERS });
    });

    render(<AdminUsersPage />);

    fireEvent.change(await screen.findByTestId("legend-select-synastry"), {
      target: { value: "both" },
    });

    await waitFor(() =>
      expect(mockedFetch).toHaveBeenCalledWith("/api/admin/profile-pages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: "synastry", audience: "both" }),
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("legend-select-synastry")).toHaveValue("both"),
    );
    // Setting an override (audience ≠ default) reveals the Reset button.
    expect(screen.getByTestId("legend-reset-synastry")).toBeInTheDocument();
  });

  it("DELETE-resets a legend override back to the registry default", async () => {
    mockedFetch.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/admin/profile-pages" && init?.method === "DELETE") {
        return Promise.resolve({ ok: true, json: async () => ({ reset: true }) });
      }
      if (url === "/api/admin/profile-pages") {
        return Promise.resolve({ ok: true, json: async () => ({ pages: LEGEND }) });
      }
      return Promise.resolve({ ok: true, json: async () => USERS });
    });

    render(<AdminUsersPage />);

    fireEvent.click(await screen.findByTestId("legend-reset-/dashboard/chart"));

    await waitFor(() =>
      expect(mockedFetch).toHaveBeenCalledWith(
        "/api/admin/profile-pages?key=%2Fdashboard%2Fchart",
        { method: "DELETE" },
      ),
    );
    await waitFor(() =>
      expect(screen.getByTestId("legend-select-/dashboard/chart")).toHaveValue("astrologer"),
    );
    // Reset also removes the Reset affordance (no longer overridden).
    expect(screen.queryByTestId("legend-reset-/dashboard/chart")).not.toBeInTheDocument();
  });

  it("shows an error when the legend PATCH fails and keeps the row value", async () => {
    mockedFetch.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/admin/profile-pages" && init?.method === "PATCH") {
        return Promise.resolve({ ok: false });
      }
      if (url === "/api/admin/profile-pages") {
        return Promise.resolve({ ok: true, json: async () => ({ pages: LEGEND }) });
      }
      return Promise.resolve({ ok: true, json: async () => USERS });
    });

    render(<AdminUsersPage />);

    fireEvent.change(await screen.findByTestId("legend-select-synastry"), {
      target: { value: "both" },
    });

    expect(
      await screen.findByText("Failed to update the page profile."),
    ).toBeInTheDocument();
    expect(screen.getByTestId("legend-select-synastry")).toHaveValue("general");
  });
});
