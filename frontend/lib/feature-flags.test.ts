import {
  FEATURE_FLAGS,
  FEATURE_KEYS,
  FEATURE_MODES,
  anyPremiumFeature,
  defaultFeatureModes,
  featureAccess,
  isFeatureKey,
  isFeatureMode,
  resolveFeatureModes,
  type FeatureModes,
} from "@/lib/feature-flags";

const withNavatara = (mode: FeatureModes["navatara_report"]): FeatureModes => ({
  ...defaultFeatureModes(),
  navatara_report: mode,
});

describe("registry", () => {
  it("defaults Navatara to FREE and exposes all keys", () => {
    expect(FEATURE_FLAGS.navatara_report.defaultMode).toBe("FREE");
    expect(FEATURE_KEYS).toContain("navatara_report");
    expect(defaultFeatureModes()).toEqual({ navatara_report: "FREE" });
  });

  it("gives every flag a label, description and valid default", () => {
    for (const key of FEATURE_KEYS) {
      expect(FEATURE_FLAGS[key].label).not.toBe("");
      expect(FEATURE_FLAGS[key].description).not.toBe("");
      expect(FEATURE_MODES).toContain(FEATURE_FLAGS[key].defaultMode);
    }
  });
});

describe("guards", () => {
  it("recognises registered keys only", () => {
    expect(isFeatureKey("navatara_report")).toBe(true);
    expect(isFeatureKey("nope")).toBe(false);
    expect(isFeatureKey("toString")).toBe(false);
    expect(isFeatureKey("__proto__")).toBe(false);
    expect(isFeatureKey(undefined)).toBe(false);
  });

  it("recognises the four modes only", () => {
    for (const mode of ["FREE", "PREMIUM", "DISABLED", "HIDDEN"]) expect(isFeatureMode(mode)).toBe(true);
    expect(isFeatureMode("free")).toBe(false);
    expect(isFeatureMode(3)).toBe(false);
    expect(isFeatureMode(null)).toBe(false);
  });
});

describe("resolveFeatureModes", () => {
  it("applies valid overrides", () => {
    expect(resolveFeatureModes({ navatara_report: "PREMIUM" })).toEqual({ navatara_report: "PREMIUM" });
    expect(resolveFeatureModes({ navatara_report: "HIDDEN" })).toEqual({ navatara_report: "HIDDEN" });
  });

  it("ignores unknown keys and invalid modes", () => {
    expect(resolveFeatureModes({ navatara_report: "BANANA", other: "HIDDEN" })).toEqual({ navatara_report: "FREE" });
    expect(resolveFeatureModes({ navatara_report: null })).toEqual({ navatara_report: "FREE" });
  });

  it.each([null, undefined, "x", 5, true])("falls back to defaults for non-object input %p", (input) => {
    expect(resolveFeatureModes(input)).toEqual(defaultFeatureModes());
  });

  it("does not mutate or alias the defaults", () => {
    const first = resolveFeatureModes({ navatara_report: "HIDDEN" });
    expect(defaultFeatureModes().navatara_report).toBe("FREE");
    expect(resolveFeatureModes({}).navatara_report).toBe("FREE");
    expect(first.navatara_report).toBe("HIDDEN");
  });
});

describe("featureAccess", () => {
  it("is pending until flags have loaded", () => {
    expect(featureAccess("navatara_report", null, true)).toBe("pending");
  });

  it("FREE is available to everyone, regardless of tier knowledge", () => {
    for (const premium of [true, false, null]) {
      expect(featureAccess("navatara_report", withNavatara("FREE"), premium)).toBe("available");
    }
  });

  it("PREMIUM is available, locked, or pending depending on the tier", () => {
    const modes = withNavatara("PREMIUM");
    expect(featureAccess("navatara_report", modes, true)).toBe("available");
    expect(featureAccess("navatara_report", modes, false)).toBe("locked");
    expect(featureAccess("navatara_report", modes, null)).toBe("pending");
  });

  it("DISABLED and HIDDEN ignore the tier, even premium", () => {
    for (const premium of [true, false, null]) {
      expect(featureAccess("navatara_report", withNavatara("DISABLED"), premium)).toBe("disabled");
      expect(featureAccess("navatara_report", withNavatara("HIDDEN"), premium)).toBe("hidden");
    }
  });
});

describe("anyPremiumFeature", () => {
  it("is true only when some loaded flag is PREMIUM", () => {
    expect(anyPremiumFeature(null)).toBe(false);
    expect(anyPremiumFeature(withNavatara("FREE"))).toBe(false);
    expect(anyPremiumFeature(withNavatara("DISABLED"))).toBe(false);
    expect(anyPremiumFeature(withNavatara("PREMIUM"))).toBe(true);
  });
});
