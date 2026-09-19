/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  ThreeDExpiryBanner,
  calculateDaysRemaining,
} from "@/components/chart/ThreeDExpiryBanner";

describe("ThreeDExpiryBanner", () => {
  describe("calculateDaysRemaining", () => {
    it("returns correct days remaining", () => {
      const now = new Date("2026-09-19T12:00:00Z");
      const inThreeDays = new Date("2026-09-22T12:00:00Z");
      expect(calculateDaysRemaining(inThreeDays, now)).toBe(3);
    });

    it("returns null for null or invalid inputs", () => {
      expect(calculateDaysRemaining(null)).toBeNull();
      expect(calculateDaysRemaining("not-a-date")).toBeNull();
    });
  });

  describe("rendering conditions", () => {
    it("renders when expiresAt is within 7 days for a non-premium user", () => {
      const expiresAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
      render(
        <ThreeDExpiryBanner
          expiresAt={expiresAt}
          isPremium={false}
          priceInRupees={499}
          durationDays={180}
        />,
      );

      const banner = screen.getByTestId("three-d-expiry-banner");
      expect(banner).toBeInTheDocument();
      expect(banner).toHaveTextContent(/expires in 3 days/i);
      expect(banner).toHaveTextContent(/Renew for 180 days/i);
    });

    it("does not render when user is Premium (even if expiresAt is set)", () => {
      const expiresAt = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
      const { container } = render(
        <ThreeDExpiryBanner
          expiresAt={expiresAt}
          isPremium={true}
        />,
      );

      expect(container).toBeEmptyDOMElement();
    });

    it("does not render when expiresAt is more than 7 days away", () => {
      const expiresAt = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString();
      const { container } = render(
        <ThreeDExpiryBanner
          expiresAt={expiresAt}
          isPremium={false}
        />,
      );

      expect(container).toBeEmptyDOMElement();
    });

    it("does not render when access has already expired", () => {
      const expiresAt = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
      const { container } = render(
        <ThreeDExpiryBanner
          expiresAt={expiresAt}
          isPremium={false}
        />,
      );

      expect(container).toBeEmptyDOMElement();
    });

    it("does not render when expiresAt is null", () => {
      const { container } = render(
        <ThreeDExpiryBanner
          expiresAt={null}
          isPremium={false}
        />,
      );

      expect(container).toBeEmptyDOMElement();
    });

    it("calls onRenew when the renew button is clicked", () => {
      const onRenew = jest.fn();
      const expiresAt = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();

      render(
        <ThreeDExpiryBanner
          expiresAt={expiresAt}
          isPremium={false}
          priceInRupees={499}
          onRenew={onRenew}
        />,
      );

      const renewBtn = screen.getByTestId("three-d-renew-button");
      expect(renewBtn).toHaveTextContent("Renew (₹499)");
      fireEvent.click(renewBtn);
      expect(onRenew).toHaveBeenCalledTimes(1);
    });
  });
});
