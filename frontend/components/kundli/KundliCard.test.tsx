/**
 * @jest-environment jsdom
 */
/**
 * Tests for the saved-charts card (Task F): inline edit/delete icon buttons
 * that must not trigger the whole-card link navigation, delete wiring to
 * DELETE /api/kundli/[id] + router.refresh, and the uniform-height/
 * line-clamp structure.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { KundliCard, type KundliCardData } from "./KundliCard";

const mockPush = jest.fn();
const mockRefresh = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}));

const kundli: KundliCardData = {
  id: "k1",
  name: "Alice",
  dateOfBirth: "1990-01-01",
  timeOfBirth: "10:30",
  placeOfBirth: "Bengaluru",
};

describe("KundliCard", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = mockedFetch as unknown as typeof fetch;
    window.confirm = jest.fn(() => true);
  });

  it("renders the card as a link to the detail page with name and place", () => {
    render(<KundliCard kundli={kundli} />);

    // The whole card is one link (the icon links are nested with their own
    // names), so match the outer card link by its href-bearing element.
    const cardLink = screen.getByRole("link", {
      name: (accessibleName, element) =>
        element.getAttribute("href") === "/dashboard/kundlis/k1" &&
        accessibleName.includes("Alice"),
    });
    expect(cardLink).toHaveAttribute("href", "/dashboard/kundlis/k1");
    expect(screen.getByText("Bengaluru")).toBeInTheDocument();
  });

  it("links the edit icon to the edit route and navigates there on click", () => {
    render(<KundliCard kundli={kundli} />);

    const editLink = screen.getByRole("link", { name: "Edit Alice" });
    expect(editLink).toHaveAttribute("href", "/dashboard/kundlis/k1/edit");

    fireEvent.click(editLink);
    expect(mockPush).toHaveBeenCalledWith("/dashboard/kundlis/k1/edit");
  });

  it("deletes via the delete icon after confirm and refreshes the list", async () => {
    render(<KundliCard kundli={kundli} />);

    fireEvent.click(screen.getByRole("button", { name: "Delete Alice" }));

    await waitFor(() => {
      expect(mockedFetch).toHaveBeenCalledWith("/api/kundli/k1", {
        method: "DELETE",
      });
    });
    await waitFor(() => {
      expect(mockRefresh).toHaveBeenCalledTimes(1);
    });
  });

  it("does not delete when confirm is dismissed", async () => {
    window.confirm = jest.fn(() => false);

    render(<KundliCard kundli={kundli} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete Alice" }));

    await waitFor(() => {
      expect(window.confirm).toHaveBeenCalled();
    });
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("shows an error and does not navigate away when the DELETE fails", async () => {
    mockedFetch.mockResolvedValue({ ok: false });

    render(<KundliCard kundli={kundli} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete Alice" }));

    await waitFor(() => {
      expect(
        screen.getByText("Failed to delete kundli. Please try again."),
      ).toBeInTheDocument();
    });
    expect(mockRefresh).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });
});
