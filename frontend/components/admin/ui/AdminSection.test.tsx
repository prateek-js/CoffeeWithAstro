/**
 * @jest-environment jsdom
 */
/**
 * Tests for `AdminSection` (Task 4 of the admin portal UI cleanup): a titled
 * card (a `Card`-styled surface) with optional description, an optional
 * actions slot, and a `data-testid` passed through to its root element.
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import { AdminSection } from "./AdminSection";

describe("AdminSection", () => {
  it("renders children inside the section card", () => {
    render(<AdminSection>Section body</AdminSection>);

    expect(screen.getByText("Section body")).toBeInTheDocument();
  });

  it("renders the optional title and description", () => {
    render(
      <AdminSection
        title="Profile pages"
        description="Where each profile renders from."
      >
        Body
      </AdminSection>,
    );

    expect(screen.getByText("Profile pages")).toBeInTheDocument();
    expect(screen.getByText("Where each profile renders from.")).toBeInTheDocument();
  });

  it("renders the actions slot", () => {
    render(
      <AdminSection title="Users" actions={<button type="button">Export</button>}>
        Body
      </AdminSection>,
    );

    expect(screen.getByRole("button", { name: "Export" })).toBeInTheDocument();
  });

  it("passes data-testid to the root element", () => {
    const { container } = render(
      <AdminSection data-testid="profile-section">Body</AdminSection>,
    );

    expect(container.firstElementChild).toHaveAttribute("data-testid", "profile-section");
  });

  it("does not render an empty title/description block when neither is given", () => {
    const { container } = render(<AdminSection>Body only</AdminSection>);

    expect(container.querySelector("h2")).not.toBeInTheDocument();
  });
});
