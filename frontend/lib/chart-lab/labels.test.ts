import { labelsFor } from "./labels";

describe("Chart Lab profile labels", () => {
  it("uses plain-language labels for GENERAL users", () => {
    const labels = labelsFor("GENERAL");
    expect(labels.ascendant).toBe("Rising sign (Ascendant)");
    expect(labels.moonSign).toBe("Moon sign");
    expect(labels.house(7)).toBe("House 7: partnerships");
    expect(labels.dasha).toBe("Planetary period (Dasha)");
    expect(labels.retrograde).toBe("Appearing to move backward");
  });

  it("uses classical labels for ASTROLOGER users", () => {
    const labels = labelsFor("ASTROLOGER");
    expect(labels.ascendant).toBe("Lagna");
    expect(labels.moonSign).toBe("Moon Rashi");
    expect(labels.house(7)).toBe("7th Bhava");
    expect(labels.dasha).toBe("Vimshottari Dasha");
    expect(labels.retrograde).toBe("Retrograde");
  });
});
