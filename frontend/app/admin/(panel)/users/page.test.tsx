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

describe("AdminUsersPage profile switcher (TASK-055)", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn();
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("renders a Profile select per user with their current value", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => USERS });

    render(<AdminUsersPage />);

    const generalSelect = await screen.findByTestId("profile-select-general@example.com");
    expect(generalSelect).toHaveValue("GENERAL");
    expect(screen.getByTestId("profile-select-astro@example.com")).toHaveValue("ASTROLOGER");
  });

  it("PATCHes the profile route and applies the change to the row", async () => {
    mockedFetch
      .mockResolvedValueOnce({ ok: true, json: async () => USERS })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "user-1", email: "general@example.com", profileType: "ASTROLOGER" }),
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
    mockedFetch
      .mockResolvedValueOnce({ ok: true, json: async () => USERS })
      .mockResolvedValueOnce({ ok: false });

    render(<AdminUsersPage />);

    const select = await screen.findByTestId("profile-select-general@example.com");
    fireEvent.change(select, { target: { value: "ASTROLOGER" } });

    expect(
      await screen.findByText("Failed to update experience profile."),
    ).toBeInTheDocument();
    expect(select).toHaveValue("GENERAL");
  });

  it("shows the live profile-pages legend from the registry", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => USERS });

    render(<AdminUsersPage />);

    expect(await screen.findByTestId("profile-pages-legend")).toBeInTheDocument();
    // The legend is sourced from lib/user-profile.ts's PROFILE_PAGES and
    // shows each page's audience classification.
    expect(screen.getAllByText("astrologer").length).toBeGreaterThan(0);
    expect(screen.getAllByText("both").length).toBeGreaterThan(0);
  });
});
