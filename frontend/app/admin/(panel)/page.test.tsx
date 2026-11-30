/**
 * @jest-environment jsdom
 */
/**
 * Tests for the admin home page (Task 5 of the admin portal UI cleanup):
 * the page is rebuilt from the single navigation list (`ADMIN_NAV`) — one
 * card per group except Overview, every non-home item appearing exactly
 * once as a link with its description. This pins the fix for the old
 * page's gap: it linked only 8 of the admin pages.
 */
import "@testing-library/jest-dom";
import { render, screen, within } from "@testing-library/react";

import { ADMIN_NAV, adminSlug } from "@/lib/admin-nav";

import AdminHomePage from "./page";

/** Every group whose items are card rows on the home page. */
const CARD_GROUPS = ADMIN_NAV.filter((group) => group.id !== "overview");

describe("AdminHomePage", () => {
  it("renders the h1 title and a one-line description", () => {
    render(<AdminHomePage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Admin control panel" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Every admin page, grouped like the sidebar."),
    ).toBeInTheDocument();
  });

  it("shows one card per non-Overview group, titled with the group's label", () => {
    render(<AdminHomePage />);

    expect(screen.getAllByTestId(/^admin-home-card-/)).toHaveLength(
      CARD_GROUPS.length,
    );
    for (const group of CARD_GROUPS) {
      const card = screen.getByTestId(`admin-home-card-${group.id}`);
      expect(
        within(card).getByRole("heading", { name: group.label }),
      ).toBeInTheDocument();
    }
    // Overview contributes no card: its Home item is the page's own header.
    expect(screen.queryByTestId("admin-home-card-overview")).not.toBeInTheDocument();
  });

  it("lists every non-home nav item exactly once as a link with its description", () => {
    const { container } = render(<AdminHomePage />);

    // 14 links: every ADMIN_NAV item except the Overview group's Home.
    expect(
      container.querySelectorAll("[data-testid^='admin-home-link-']"),
    ).toHaveLength(14);

    for (const group of CARD_GROUPS) {
      const card = screen.getByTestId(`admin-home-card-${group.id}`);
      for (const item of group.items) {
        const link = within(card).getByTestId(
          `admin-home-link-${adminSlug(item.href)}`,
        );
        expect(link).toHaveAttribute("href", item.href);
        expect(link).toHaveTextContent(item.label);
        expect(link).toHaveTextContent(item.description);
      }
    }

    // The Home item is the page's own header, not a card row (an empty slug
    // would mean the home href was rendered as a link).
    expect(screen.queryByTestId("admin-home-link-")).not.toBeInTheDocument();
  });

  it("links the pages the old list omitted, with their descriptions", () => {
    render(<AdminHomePage />);

    const omitted = [
      {
        label: "All rules",
        href: "/admin/rules",
        description: "Every rule in the app, from every user.",
      },
      {
        label: "Credit packs",
        href: "/admin/credit-packs",
        description: "Token packs shown in the buy modal.",
      },
      {
        label: "Deployment hub",
        href: "/admin/deployment",
        description: "Deployment targets and controls.",
      },
    ] as const;
    for (const item of omitted) {
      const link = screen.getByTestId(`admin-home-link-${adminSlug(item.href)}`);
      expect(link).toHaveAttribute("href", item.href);
      expect(link).toHaveTextContent(item.label);
      expect(link).toHaveTextContent(item.description);
    }
  });

  it("makes no network call", () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;

    render(<AdminHomePage />);

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
