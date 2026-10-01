/**
 * TASK-037 boundary tests for `calculateDaysRemaining` — the countdown
 * math ported from web's `ThreeDExpiryBanner.tsx` (byte-identical rule:
 * render only when 0 <= daysRemaining <= 7). Both copies share the same
 * edge cases, so the case list mirrors web's function exactly.
 */
import { calculateDaysRemaining } from "../ThreeDExpiryBannerNative";

const NOW = new Date("2026-10-01T12:00:00Z");

describe("calculateDaysRemaining", () => {
  it("returns null for a null/absent expiry", () => {
    expect(calculateDaysRemaining(null, NOW)).toBeNull();
  });

  it("returns null for an unparseable date string", () => {
    expect(calculateDaysRemaining("not-a-date", NOW)).toBeNull();
  });

  it("expires the instant NOW rounds to 0 — the window's last moment", () => {
    expect(calculateDaysRemaining("2026-10-01T12:00:00Z", NOW)).toBe(0);
  });

  it("6h ahead rounds up to 1 (Math.ceil) — inside the window", () => {
    expect(calculateDaysRemaining("2026-10-01T18:00:00Z", NOW)).toBe(1);
  });

  it("exactly 24h away is 1 day", () => {
    expect(calculateDaysRemaining("2026-10-02T12:00:00Z", NOW)).toBe(1);
  });

  it("6.5 days away rounds up to 7 — last day inside the window", () => {
    expect(calculateDaysRemaining("2026-10-08T00:00:00Z", NOW)).toBe(7);
  });

  it("8 days away is outside the window (banner hidden)", () => {
    const days = calculateDaysRemaining("2026-10-09T12:00:00Z", NOW);
    expect(days).toBe(8);
    expect(days! > 7).toBe(true);
  });

  it("12h past expiry rounds up to -1 (banner hidden, no renewal prompt)", () => {
    expect(calculateDaysRemaining("2026-09-30T12:00:00Z", NOW)).toBe(-1);
    expect(calculateDaysRemaining("2026-09-29T12:00:00Z", NOW)).toBe(-2);
  });
});
