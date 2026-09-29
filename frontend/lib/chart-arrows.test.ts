import { computeAspectArrow } from "@/lib/chart-arrows";

describe("computeAspectArrow", () => {
  test("horizontal line: pulls the start forward and the end/arrowhead back from the centers", () => {
    const arrow = computeAspectArrow(0, 0, 100, 0);

    expect(arrow.x1).toBeCloseTo(18);
    expect(arrow.y1).toBeCloseTo(0);
    expect(arrow.x2).toBeCloseTo(71);
    expect(arrow.y2).toBeCloseTo(0);
    expect(arrow.arrowheadPoints).toBe("80,0 71,3.5 71,-3.5");
    expect(arrow.badgeX).toBeCloseTo(32);
    expect(arrow.badgeY).toBeCloseTo(0);
  });

  test("vertical line: perpendicular offsets flip to the x-axis", () => {
    const arrow = computeAspectArrow(0, 0, 0, 100);

    expect(arrow.x1).toBeCloseTo(0);
    expect(arrow.y1).toBeCloseTo(18);
    expect(arrow.x2).toBeCloseTo(0);
    expect(arrow.y2).toBeCloseTo(71);
    expect(arrow.arrowheadPoints).toBe("0,80 -3.5,71 3.5,71");
  });

  test("degenerate case (source === target) never divides by zero", () => {
    const arrow = computeAspectArrow(50, 50, 50, 50);

    expect(Number.isFinite(arrow.x1)).toBe(true);
    expect(Number.isFinite(arrow.y1)).toBe(true);
    expect(Number.isFinite(arrow.x2)).toBe(true);
    expect(Number.isFinite(arrow.y2)).toBe(true);
  });

  test("custom options are honored", () => {
    const arrow = computeAspectArrow(0, 0, 100, 0, {
      startPad: 10,
      endPad: 10,
      headLength: 5,
      headWidth: 4,
      badgeFraction: 0.5,
    });

    expect(arrow.x1).toBeCloseTo(10);
    expect(arrow.x2).toBeCloseTo(85);
    expect(arrow.arrowheadPoints).toBe("90,0 85,2 85,-2");
    expect(arrow.badgeX).toBeCloseTo(50);
  });
});
