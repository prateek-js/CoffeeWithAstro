/**
 * Runtime feature flags (TASK-039).
 *
 * Pure, dependency-free module shared by the server routes, the web client
 * and (as a verbatim copy, `mobile/lib/feature-flags.ts`) the mobile app.
 *
 * The REGISTRY below is the source of truth for which flags exist and what
 * each defaults to. The database (`feature_flags` table) only stores admin
 * OVERRIDES: a flag with no row, or a row with an unrecognised mode, simply
 * uses its registry default (as does a mode the flag does not allow). That keeps "add a flag" a code-only change (one
 * registry entry) and makes every DB failure degrade to known defaults.
 *
 * Modes:
 *   FREE      available to everyone
 *   PREMIUM   available to Premium-tier users; everyone else sees an upgrade prompt
 *   DISABLED  visible but switched off ("temporarily unavailable") - a kill switch
 *   HIDDEN    not shown anywhere
 */

export const FEATURE_MODES = ["FREE", "PREMIUM", "DISABLED", "HIDDEN"] as const;
export type FeatureMode = (typeof FEATURE_MODES)[number];

export type FeaturePlatform = "web" | "mobile";

/** Admin-page grouping, in display order. */
export const FEATURE_GROUPS = ["Chart views", "Features"] as const;
export type FeatureGroup = (typeof FEATURE_GROUPS)[number];

export interface FeatureFlagDefinition {
  label: string;
  description: string;
  group: FeatureGroup;
  defaultMode: FeatureMode;
  /** Modes an admin may choose. Omitted = all four. */
  modes?: readonly FeatureMode[];
  /** Where the feature exists. Omitted = both. Informational (shown in admin). */
  platforms?: readonly FeaturePlatform[];
  /** Extra admin-facing caveat. */
  note?: string;
}

/** Modes for features that sell their own standalone access: Premium-only would lock out paying buyers. */
const NO_PREMIUM_MODE = ["FREE", "DISABLED", "HIDDEN"] as const;
const OWN_ACCESS_NOTE =
  'Has its own purchase / Premium access rules. "Free" leaves those unchanged; Premium-only is not offered because it would lock out people who bought access.';

export const FEATURE_FLAGS = {
  navatara_report: {
    label: "Navatara Chakra report",
    description:
      "The Navatara tab on a birth chart: Tara analysis of Dasha lords and transits, warnings, and PDF export.",
    group: "Chart views",
    defaultMode: "FREE",
  },
  jaimini_reading: {
    label: "Jaimini AI reading",
    description:
      "The Reading tab in the Jaimini system: an AI life reading from the Chara Karakas, Karakamsa, Chara Dasha and current transits. Each reading uses one AI question or token.",
    group: "Chart views",
    defaultMode: "FREE",
    platforms: ["web"],
  },
  kp_table: {
    label: "KP table",
    description: "The KP (Krishnamurti Paddhati) cusp and sub-lord table tab on a birth chart.",
    group: "Chart views",
    defaultMode: "FREE",
  },
  divisional_charts: {
    label: "Divisional (varga) charts",
    description: "The divisional chart tab (D9 Navamsa and the other vargas).",
    group: "Chart views",
    defaultMode: "FREE",
  },
  transit_chart: {
    label: "Transit",
    description:
      "The Transit tab (web and mobile): the Lagna/Moon dual-lens transit simulator with Ashtakavarga, Vedha and Dasha overlays.",
    group: "Chart views",
    defaultMode: "FREE",
  },
  three_d_chart: {
    label: "3D celestial chart",
    description: "The 3D astrolabe tab.",
    group: "Chart views",
    defaultMode: "FREE",
    modes: NO_PREMIUM_MODE,
    note: OWN_ACCESS_NOTE,
  },
  daily_brew: {
    label: "Daily Brew",
    description: "The per-chart Daily Brew page (roast profile, panchang, energy barometers) and its links.",
    group: "Features",
    defaultMode: "FREE",
  },
  synastry: {
    label: "Synastry (compatibility)",
    description: "Compare two charts for compatibility.",
    group: "Features",
    defaultMode: "FREE",
  },
  family_charts: {
    label: "Family charts",
    description:
      "The Family tab: view up to 4 saved charts side by side and switch every chart (or each one) through the divisional charts D1-D60.",
    group: "Features",
    defaultMode: "PREMIUM",
    platforms: ["web"],
  },
  chart_lab: {
    label: "Chart Lab",
    description: "Practice charts from plain text and charts for arbitrary moments, with no predictions.",
    group: "Features",
    defaultMode: "FREE",
    platforms: ["web"],
  },
  research_lab: {
    label: "Research Lab",
    description: "Reduced public chart snapshots for Premium astrologer research, with versioned consent and immediate revocation.",
    group: "Features",
    defaultMode: "HIDDEN",
    modes: ["PREMIUM", "DISABLED", "HIDDEN"],
    platforms: ["web"],
    note: "Exposes reduced personal birth information. Keep HIDDEN until the consent caption, disclosed fields, audit retention and applicable legal requirements have passed legal review.",
  },
  predictions: {
    label: "Predictions",
    description: "The per-chart predictions page.",
    group: "Features",
    defaultMode: "FREE",
  },
  rule_engine: {
    label: "Rules engine (Run Rules & Results)",
    description: "Running the astrological rule set against a chart and viewing the matched results.",
    group: "Features",
    defaultMode: "FREE",
  },
  coffee_reader: {
    label: "Coffee Cup Reader",
    description: "Upload a coffee-cup photo for an AI tasseography reading.",
    group: "Features",
    defaultMode: "FREE",
  },
  dream_oracle: {
    label: "Dream Oracle",
    description: "The AI dream interpreter (Swapna Prasna).",
    group: "Features",
    defaultMode: "FREE",
  },
  ai_assistant: {
    label: "AI Assistant",
    description: "The AI chat assistant: the Assistant tab and the per-chart Ask AI screen.",
    group: "Features",
    defaultMode: "FREE",
    platforms: ["mobile"],
  },
  yearly_report: {
    label: "Yearly Report",
    description:
      "A plain-language yearly report with a clear timeline of what to expect, plus PDF download. Each report uses one AI question or token.",
    group: "Features",
    defaultMode: "FREE",
    platforms: ["web"],
  },
  pricing_page: {
    label: "Pricing page",
    description: "The public /pricing page and Pricing links in navigation and footers.",
    group: "Features",
    defaultMode: "HIDDEN",
    modes: NO_PREMIUM_MODE,
    platforms: ["web"],
  },
  upgrade_premium: {
    label: "Upgrade & Premium",
    description:
      "The /dashboard/upgrade page, Upgrade & Credits navigation tab, and Upgrade to Premium prompts.",
    group: "Features",
    defaultMode: "HIDDEN",
    modes: NO_PREMIUM_MODE,
    platforms: ["web"],
  },
} as const satisfies Record<string, FeatureFlagDefinition>;

export type FeatureKey = keyof typeof FEATURE_FLAGS;

export const FEATURE_KEYS = Object.keys(FEATURE_FLAGS) as FeatureKey[];

export type FeatureModes = Record<FeatureKey, FeatureMode>;

export function isFeatureKey(value: unknown): value is FeatureKey {
  return typeof value === "string" && Object.hasOwn(FEATURE_FLAGS, value);
}

export function isFeatureMode(value: unknown): value is FeatureMode {
  return typeof value === "string" && (FEATURE_MODES as readonly string[]).includes(value);
}

/** Modes an admin may set for this flag. */
export function allowedModes(key: FeatureKey): readonly FeatureMode[] {
  return (FEATURE_FLAGS[key] as FeatureFlagDefinition).modes ?? FEATURE_MODES;
}

export function isModeAllowed(key: FeatureKey, mode: FeatureMode): boolean {
  return allowedModes(key).includes(mode);
}

/** Every flag at its registry default. */
export function defaultFeatureModes(): FeatureModes {
  const modes = {} as FeatureModes;
  for (const key of FEATURE_KEYS) modes[key] = FEATURE_FLAGS[key].defaultMode;
  return modes;
}

/**
 * Merges untrusted overrides (DB rows or a network payload) onto the
 * defaults. Unknown keys and invalid modes are ignored, so a stale client, a
 * removed flag or a hand-edited row can never produce an unexpected state.
 */
export function resolveFeatureModes(overrides: unknown): FeatureModes {
  const modes = defaultFeatureModes();
  if (overrides === null || typeof overrides !== "object") return modes;
  for (const [key, mode] of Object.entries(overrides as Record<string, unknown>)) {
    if (isFeatureKey(key) && isFeatureMode(mode) && isModeAllowed(key, mode)) modes[key] = mode;
  }
  return modes;
}

/**
 * What a client should do with a feature:
 *   available  render it
 *   locked     render an upgrade prompt
 *   disabled   render a "temporarily unavailable" notice
 *   hidden     render nothing (and drop its nav entry)
 *   pending    not enough information yet (flags or the user's tier are still
 *              loading); render nothing so a hidden/disabled/locked feature
 *              never flashes as available
 */
export type FeatureAccess = "available" | "locked" | "disabled" | "hidden" | "pending";

/**
 * `modes` is null until the first flag fetch settles; `isPremium` is null
 * until the user's tier is known (only consulted for PREMIUM features).
 */
export function featureAccess(
  key: FeatureKey,
  modes: FeatureModes | null,
  isPremium: boolean | null,
): FeatureAccess {
  if (modes === null) return "pending";
  switch (modes[key]) {
    case "FREE":
      return "available";
    case "PREMIUM":
      if (isPremium === null) return "pending";
      return isPremium ? "available" : "locked";
    case "DISABLED":
      return "disabled";
    case "HIDDEN":
      return "hidden";
  }
}

/** True when any flag needs the user's tier to resolve. */
export function anyPremiumFeature(modes: FeatureModes | null): boolean {
  return modes !== null && FEATURE_KEYS.some((key) => modes[key] === "PREMIUM");
}

/** Client poll interval: how quickly an admin change reaches an open app. */
export const FEATURE_FLAG_POLL_MS = 60_000;
