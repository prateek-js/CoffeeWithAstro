/**
 * @jest-environment jsdom
 */
/**
 * Tests for `AdminPageHeader` (Task 4 of the admin portal UI cleanup): the
 * page's `<h1>` with an optional description, an optional trailing action
 * slot, and optional breadcrumbs (a `nav[aria-label="Breadcrumb"]` whose
 * entries with an `href` render as links and whose last entry renders as
 * plain text).
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import { AdminPageHeader } from "./AdminPageHeader";

describe("AdminPageHeader", () => {
  it("renders the title as the page's h1", () => {
    render(<AdminPageHeader title="Credit Packs" />);

    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading).toHaveTextContent("Credit Packs");
  });

  it("renders the optional description", () => {
    render(
      <AdminPageHeader
        title="Credit Packs"
        description="Configure the token packs shown in the Buy tokens modal."
      />,
    );

    expect(
      screen.getByText("Configure the token packs shown in the Buy tokens modal."),
    ).toBeInTheDocument();
  });

  it("renders the action slot", () => {
    render(
      <AdminPageHeader
        title="Credit Packs"
        action={<button type="button">Add New</button>}
      />,
    );

    expect(screen.getByRole("button", { name: "Add New" })).toBeInTheDocument();
  });

  it("renders breadcrumb entries with an href as links and the last entry as plain text", () => {
    render(
      <AdminPageHeader
        title="Rule detail"
        breadcrumbs={[
          { label: "Rules", href: "/admin/rules" },
          { label: "Editing", href: "/admin/rules/edit" },
          { label: "Daily Transit" },
        ]}
      />,
    );

    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    const links = Array.from(nav.querySelectorAll("a"));
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute("href", "/admin/rules");
    expect(links[0]).toHaveTextContent("Rules");
    expect(links[1]).toHaveAttribute("href", "/admin/rules/edit");
    expect(nav.textContent).toContain("Daily Transit");
  });

  it("renders a breadcrumb entry without an href as plain text, not a link", () => {
    render(
      <AdminPageHeader
        title="Rule detail"
        breadcrumbs={[{ label: "Rules", href: "/admin/rules" }, { label: "Current" }]}
      />,
    );

    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(nav.querySelectorAll("a")).toHaveLength(1);
    expect(screen.queryByText("Current", { selector: "a" })).not.toBeInTheDocument();
  });

  it("does not render a breadcrumb nav when none are given", () => {
    render(<AdminPageHeader title="Users" />);

    expect(screen.queryByRole("navigation", { name: "Breadcrumb" })).not.toBeInTheDocument();
  });
});
