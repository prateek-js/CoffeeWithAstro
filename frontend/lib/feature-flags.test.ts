import {
  FEATURE_FLAGS,
  FEATURE_GROUPS,
  FEATURE_KEYS,
  FEATURE_MODES,
  allowedModes,
  anyPremiumFeature,
  defaultFeatureModes,
  featureAccess,
  isFeatureKey,
  isFeatureMode,
  isModeAllowed,
  resolveFeatureModes,
  type FeatureFlagDefinition,
  type FeatureModes,
} from "@/lib/feature-flags";

const withNavatara = (mode: FeatureModes["navatara_report"]): FeatureModes => ({
  ...defaultFeatureModes(),
  navatara_report: mode,
});

describe("registry", () => {
  it("registers the major features and chart views", () => {
    expect([...FEATURE_KEYS].sort()).toEqual(
      [
        "ai_assistant",
        "coffee_reader",
        "chart_lab",
        "daily_brew",
        "divisional_charts",
        "dream_oracle",
        "family_charts",
        "jaimini_reading",
        "kp_table",
        "navatara_report",
        "predictions",
        "pricing_page",
        "research_lab",
        "rule_engine",
        "synastry",
        "three_d_chart",
        "transit_chart",
        "upgrade_premium",
        "yearly_report",
      ].sort(),
    );
  });

  it("defaults flags to FREE except Family Premium and hidden Pricing/Upgrade/Research flags", () => {
    for (const key of FEATURE_KEYS) {
      const expected =
        key === "family_charts"
          ? "PREMIUM"
          : key === "pricing_page" || key === "upgrade_premium" || key === "research_lab"
            ? "HIDDEN"
            : "FREE";
      expect(FEATURE_FLAGS[key].defaultMode).toBe(expected);
    }
    expect(defaultFeatureModes().family_charts).toBe("PREMIUM");
    expect(defaultFeatureModes().pricing_page).toBe("HIDDEN");
    expect(defaultFeatureModes().upgrade_premium).toBe("HIDDEN");
  });

  it("gives every flag a label, description, known group and an allowed default", () => {
    for (const key of FEATURE_KEYS) {
      const definition: FeatureFlagDefinition = FEATURE_FLAGS[key];
      expect(definition.label).not.toBe("");
      expect(definition.description).not.toBe("");
      expect(FEATURE_GROUPS).toContain(definition.group);
      expect(FEATURE_MODES).toContain(definition.defaultMode);
      expect(isModeAllowed(key, definition.defaultMode)).toBe(true);
    }
  });

  it("marks single-platform features", () => {
    const platforms = (key: keyof typeof FEATURE_FLAGS): readonly string[] | undefined =>
      (FEATURE_FLAGS[key] as FeatureFlagDefinition).platforms;
    expect(platforms("transit_chart")).toBeUndefined();
    expect(platforms("ai_assistant")).toEqual(["mobile"]);
    expect(platforms("family_charts")).toEqual(["web"]);
    expect(platforms("navatara_report")).toBeUndefined();
  });
});

describe("allowed modes", () => {
  it("allows every mode by default", () => {
    expect(allowedModes("navatara_report")).toEqual(FEATURE_MODES);
    expect(isModeAllowed("navatara_report", "PREMIUM")).toBe(true);
  });

  it.each(["three_d_chart", "pricing_page", "upgrade_premium"] as const)(
    "does not offer Premium-only for %s",
    (key) => {
      expect(allowedModes(key)).toEqual(["FREE", "DISABLED", "HIDDEN"]);
      expect(isModeAllowed(key, "PREMIUM")).toBe(false);
      expect(isModeAllowed(key, "HIDDEN")).toBe(true);
    },
  );

  it("keeps Research Lab launch-gated to Premium, disabled or hidden, never FREE", () => {
    expect(allowedModes("research_lab")).toEqual(["PREMIUM", "DISABLED", "HIDDEN"]);
    expect(isModeAllowed("research_lab", "FREE")).toBe(false);
    expect(FEATURE_FLAGS.research_lab.defaultMode).toBe("HIDDEN");
    expect(resolveFeatureModes({ research_lab: "FREE" }).research_lab).toBe("HIDDEN");
  });

  it("lets an admin move the merged Transit tab to Premium", () => {
    expect(allowedModes("transit_chart")).toEqual(FEATURE_MODES);
    expect(isModeAllowed("transit_chart", "PREMIUM")).toBe(true);
    expect(resolveFeatureModes({ transit_chart: "PREMIUM" }).transit_chart).toBe("PREMIUM");
  });

  it("ignores a stored mode the flag does not allow", () => {
    expect(resolveFeatureModes({ three_d_chart: "PREMIUM" }).three_d_chart).toBe("FREE");
    expect(resolveFeatureModes({ three_d_chart: "HIDDEN" }).three_d_chart).toBe("HIDDEN");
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
    expect(resolveFeatureModes({ navatara_report: "PREMIUM" })).toEqual(withNavatara("PREMIUM"));
    expect(resolveFeatureModes({ navatara_report: "HIDDEN", kp_table: "DISABLED" })).toEqual({
      ...withNavatara("HIDDEN"),
      kp_table: "DISABLED",
    });
  });

  it("ignores unknown keys and invalid modes", () => {
    expect(resolveFeatureModes({ navatara_report: "BANANA", other: "HIDDEN" })).toEqual(defaultFeatureModes());
    expect(resolveFeatureModes({ navatara_report: null })).toEqual(defaultFeatureModes());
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
    const noFamily = (mode: FeatureModes["navatara_report"]): FeatureModes => ({
      ...withNavatara(mode),
      family_charts: "FREE",
    });
    expect(anyPremiumFeature(noFamily("FREE"))).toBe(false);
    expect(anyPremiumFeature(noFamily("DISABLED"))).toBe(false);
    expect(anyPremiumFeature(noFamily("PREMIUM"))).toBe(true);
    // Family charts is Premium by default, so a fresh install always needs the tier.
    expect(anyPremiumFeature(withNavatara("FREE"))).toBe(true);
  });
});
