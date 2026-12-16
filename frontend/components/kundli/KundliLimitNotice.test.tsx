/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { KundliLimitNotice } from "./KundliLimitNotice";

jest.mock("next-auth/react", () => ({
  useSession: () => ({ status: "authenticated" }),
}));

describe("KundliLimitNotice", () => {
  it("preserves the server limit and upgrade/manage recovery links", () => {
    render(<KundliLimitNotice limit={3} showUpgrade />);
    expect(screen.getByTestId("kundli-limit-message")).toHaveTextContent("limit of 3 saved charts");
    expect(screen.getByRole("link", { name: "⭐ Upgrade to Premium" })).toHaveAttribute(
      "href",
      "/dashboard/upgrade?reason=kundli_limit",
    );
    expect(screen.getByRole("link", { name: "Manage saved charts →" })).toHaveAttribute(
      "href",
      "/dashboard/kundlis",
    );
  });

  it("retains Manage saved charts when upgrade is hidden and handles an omitted limit", () => {
    render(<KundliLimitNotice limit={null} showUpgrade={false} />);
    expect(screen.getByTestId("kundli-limit-message")).toHaveTextContent("You've reached your free plan's chart limit.");
    expect(screen.queryByRole("link", { name: /Upgrade to Premium/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Manage saved charts →" })).toBeInTheDocument();
  });
});
