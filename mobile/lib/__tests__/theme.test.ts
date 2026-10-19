// The global jest setup mocks "@/lib/theme"; these tests need the real module.
const {
  THEMES,
  THEME_NAMES,
  DEFAULT_THEME_NAME,
  isThemeName,
} = jest.requireActual("@/lib/theme") as typeof import("@/lib/theme");

describe("mobile theme tokens (mirror of frontend/lib/design-tokens.ts)", () => {
  it("registers exactly the two web themes", () => {
    expect(THEME_NAMES).toEqual(["cosmic-dark", "latte-light"]);
  });

  it("defaults to cosmic-dark, like web", () => {
    expect(DEFAULT_THEME_NAME).toBe("cosmic-dark");
  });

  it("matches web's Midnight Roast and Stardust Latte palettes", () => {
    expect(THEMES["cosmic-dark"].colors.background).toBe("#2a1c13");
    expect(THEMES["cosmic-dark"].colors.primary).toBe("#d97706");
    expect(THEMES["latte-light"].colors.background).toBe("#fbfaf8");
    expect(THEMES["latte-light"].colors.primary).toBe("#c08497");
    expect(THEMES["cosmic-dark"].label).toBe("Midnight Roast");
    expect(THEMES["latte-light"].label).toBe("Stardust Latte");
  });

  it("uses globals.css radii", () => {
    expect(THEMES["cosmic-dark"].radii).toEqual({ sm: 6, md: 12, lg: 20, xl: 28 });
  });

  it("defines the same color roles in both themes", () => {
    expect(Object.keys(THEMES["latte-light"].colors).sort()).toEqual(
      Object.keys(THEMES["cosmic-dark"].colors).sort(),
    );
  });

  it("isThemeName rejects removed legacy names", () => {
    expect(isThemeName("latte-light")).toBe(true);
    expect(isThemeName("roasted-mocha")).toBe(false);
    expect(isThemeName("starlight-light")).toBe(false);
  });
});
