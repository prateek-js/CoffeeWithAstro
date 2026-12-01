/**
 * @jest-environment jsdom
 */
/**
 * Tests for the admin shell (Task 3 of the admin portal UI cleanup): the
 * grouped sidebar fed by `@/lib/admin-nav`, the phone menu button and
 * drawer, and the opaque content surface. The layout's guards are NOT
 * exercised here — they stay in the server layout and are pinned by
 * `app/admin/layout-structure.test.ts`.
 *
 * `usePathname` is mocked (the repo's component-test pattern), so
 * responsiveness is asserted the way the shell is built: the desktop
 * sidebar carries `hidden md:flex`, the phone bar `md:hidden` — both in
 * the DOM at every width.
 */
import "@testing-library/jest-dom";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";

import { adminNavFlat, adminSlug } from "@/lib/admin-nav";

import { AdminShell } from "./AdminShell";

let mockPathname = "/admin";

jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
}));

const logoutAction = jest.fn(async () => {});

function shellChildren() {
  return <div data-testid="page-content">Users page</div>;
}

function renderShell() {
  return render(
    <AdminShell logoutAction={logoutAction}>{shellChildren()}</AdminShell>,
  );
}

const EXPECTED_GROUP_LABELS = [
  "Overview",
  "Rules",
  "People and access",
  "Pricing and money",
  "Configuration",
  "Operations",
];

describe("AdminShell sidebar nav", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPathname = "/admin";
  });

  it("renders every group label, in the ruled order", () => {
    renderShell();

    const nav = screen.getByTestId("admin-nav");
    const labels = within(nav)
      .getAllByTestId("admin-nav-group-label")
      .map((label) => label.textContent);
    expect(labels).toEqual(EXPECTED_GROUP_LABELS);
  });

  it("renders every nav link, in order, with the ruled test ids", () => {
    renderShell();

    const nav = screen.getByTestId("admin-nav");
    const links = within(nav).getAllByRole("link");
    const expectedSlugs = adminNavFlat().map(
      (item) => adminSlug(item.href) || "home",
    );
    expect(
      links.map((link) => link.getAttribute("data-testid")),
    ).toEqual(expectedSlugs.map((slug) => `admin-nav-link-${slug}`));
    expect(links.map((link) => link.textContent)).toEqual(
      adminNavFlat().map((item) => item.label),
    );
  });

  it("labels the nav for screen readers", () => {
    renderShell();

    expect(screen.getByTestId("admin-nav")).toHaveAttribute(
      "aria-label",
      "Admin",
    );
  });

  it("marks the current page's link with aria-current and no other", () => {
    mockPathname = "/admin/credit-packs";
    renderShell();

    const nav = screen.getByTestId("admin-nav");
    for (const link of within(nav).getAllByRole("link")) {
      if (link.getAttribute("data-testid") === "admin-nav-link-credit-packs") {
        expect(link).toHaveAttribute("aria-current", "page");
      } else {
        expect(link).not.toHaveAttribute("aria-current");
      }
    }
    // The group holding the active item is the one visually marked.
    const groupLabels = within(nav).getAllByTestId("admin-nav-group-label");
    expect(groupLabels.map((label) => label.textContent)).toContain(
      "Pricing and money",
    );
    expect(
      groupLabels.find((label) => label.textContent === "Pricing and money"),
    ).toHaveClass("text-primary");
    expect(
      groupLabels.find((label) => label.textContent === "Overview"),
    ).not.toHaveClass("text-primary");
  });

  it("highlights the parent item for a subpage path", () => {
    mockPathname = "/admin/rules/new";
    renderShell();

    expect(screen.getByTestId("admin-nav-link-rules")).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByTestId("admin-nav-link-condition-types")).not.toHaveAttribute(
      "aria-current",
    );
    expect(screen.getByTestId("admin-nav-link-users")).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("marks Home active only on exactly /admin", () => {
    mockPathname = "/admin";
    renderShell();

    expect(screen.getByTestId("admin-nav-link-home")).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByTestId("admin-nav-link-rules")).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("highlights nothing on an unknown admin path without crashing", () => {
    mockPathname = "/admin/unknown";
    renderShell();

    const nav = screen.getByTestId("admin-nav");
    for (const link of within(nav).getAllByRole("link")) {
      expect(link).not.toHaveAttribute("aria-current");
    }
  });
});

describe("AdminShell responsive shell", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPathname = "/admin";
  });

  it("shows the phone menu button and hides the desktop sidebar", () => {
    renderShell();

    const bar = screen.getByTestId("admin-mobile-bar");
    expect(bar).toHaveClass("md:hidden");
    const button = screen.getByTestId("admin-mobile-menu-button");
    expect(within(bar).getByTestId("admin-mobile-menu-button")).toBe(button);
    expect(button).toHaveAttribute("aria-expanded", "false");

    const sidebar = screen.getByTestId("admin-nav").closest("aside");
    expect(sidebar).toHaveClass("hidden");
    expect(sidebar).toHaveClass("md:flex");

    expect(screen.queryByTestId("admin-mobile-drawer")).not.toBeInTheDocument();
  });

  it("opens the drawer from the menu button", () => {
    renderShell();

    fireEvent.click(screen.getByTestId("admin-mobile-menu-button"));

    const drawer = screen.getByTestId("admin-mobile-drawer");
    expect(drawer).toHaveAttribute("role", "dialog");
    expect(drawer).toHaveAttribute("aria-modal", "true");
    expect(drawer).toHaveAttribute("aria-label", "Admin");
    expect(screen.getByTestId("admin-mobile-menu-button")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    // Focus moves into the dialog when it opens.
    expect(drawer).toHaveFocus();
  });

  it("closes the drawer on Escape and returns focus to the menu button", () => {
    renderShell();

    fireEvent.click(screen.getByTestId("admin-mobile-menu-button"));
    fireEvent.keyDown(screen.getByTestId("admin-mobile-drawer"), {
      key: "Escape",
    });

    expect(screen.queryByTestId("admin-mobile-drawer")).not.toBeInTheDocument();
    expect(screen.getByTestId("admin-mobile-menu-button")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.getByTestId("admin-mobile-menu-button")).toHaveFocus();
  });

  it("closes the drawer when a nav link is clicked", () => {
    renderShell();

    fireEvent.click(screen.getByTestId("admin-mobile-menu-button"));
    const drawer = screen.getByTestId("admin-mobile-drawer");
    const link = within(drawer).getByTestId("admin-nav-link-users");
    // jsdom has no app router: cancel the default navigation the way
    // next/link's router would absorb the click in the real app, so this
    // only exercises the drawer-close behaviour.
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);

    expect(screen.queryByTestId("admin-mobile-drawer")).not.toBeInTheDocument();
    expect(screen.getByTestId("admin-mobile-menu-button")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.getByTestId("admin-mobile-menu-button")).toHaveFocus();
  });

  it("closes the drawer on a route change and returns focus to the menu button", () => {
    const view = renderShell();

    fireEvent.click(screen.getByTestId("admin-mobile-menu-button"));
    expect(screen.getByTestId("admin-mobile-drawer")).toBeInTheDocument();

    mockPathname = "/admin/settings";
    view.rerender(
      <AdminShell logoutAction={logoutAction}>{shellChildren()}</AdminShell>,
    );

    expect(screen.queryByTestId("admin-mobile-drawer")).not.toBeInTheDocument();
    expect(screen.getByTestId("admin-mobile-menu-button")).toHaveFocus();
  });

  it("keeps Tab focus cycling inside the open drawer", () => {
    renderShell();

    fireEvent.click(screen.getByTestId("admin-mobile-menu-button"));
    const drawer = screen.getByTestId("admin-mobile-drawer");
    const focusables = drawer.querySelectorAll<HTMLElement>(
      "a[href], button:not([disabled])",
    );
    expect(focusables.length).toBeGreaterThan(1);
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    expect(first.getAttribute("data-testid")).toBe("admin-nav-link-home");

    last.focus();
    fireEvent.keyDown(drawer, { key: "Tab" });
    expect(first).toHaveFocus();

    fireEvent.keyDown(drawer, { key: "Tab", shiftKey: true });
    expect(last).toHaveFocus();
  });
});

describe("AdminShell content and footer", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPathname = "/admin";
  });

  it("renders a skip link to the content area as the first focusable element", () => {
    renderShell();

    // jsdom cannot test focus order itself, so this pins the two things
    // that make it work: the link exists first in the shell's tab order
    // and points at the focusable content target.
    const skipLink = screen.getByTestId("admin-skip-link");
    expect(skipLink).toHaveAttribute("href", "#admin-content");
    expect(skipLink).toHaveClass("sr-only");
    const content = screen.getByTestId("admin-content");
    expect(content).toHaveAttribute("id", "admin-content");
    expect(content).toHaveAttribute("tabindex", "-1");
    // Preceding focusable elements (the drawer's hidden wrapper aside, the
    // phone bar) come after the link in document order — first element of
    // the tab order among the shell's links.
    const links = screen.getAllByRole("link");
    expect(links[0]).toBe(skipLink);
  });

  it("renders children on the opaque content surface", () => {
    renderShell();

    const content = screen.getByTestId("admin-content");
    expect(content).toHaveClass("bg-background");
    expect(within(content).getByTestId("page-content")).toBeInTheDocument();
  });

  it("logs out through the passed server action", async () => {
    renderShell();

    fireEvent.click(screen.getByTestId("admin-logout"));

    await waitFor(() => expect(logoutAction).toHaveBeenCalledTimes(1));
  });

  it("links back to the dashboard", () => {
    renderShell();

    expect(screen.getByTestId("admin-back-to-dashboard")).toHaveAttribute(
      "href",
      "/dashboard",
    );
  });
});
