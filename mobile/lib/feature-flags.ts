/**
 * Runtime feature flags (TASK-039).
 *
 * Pure, dependency-free module shared by the server routes, the web client
 * and (as a verbatim copy, `mobile/lib/feature-flags.ts`) the mobile app.
 * KEEP THE TWO COPIES IN SYNC (this is the mobile copy of
 * `frontend/lib/feature-flags.ts`).
 *
 * The REGISTRY below is the source of truth for which flags exist and what
 * each defaults to. The database (`feature_flags` table) only stores admin
 * OVERRIDES: a flag with no row, or a row with an unrecognised mode, simply
 * uses its registry default. That keeps "add a flag" a code-only change (one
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

export interface FeatureFlagDefinition {
  label: string;
  description: string;
  defaultMode: FeatureMode;
}

export const FEATURE_FLAGS = {
  navatara_report: {
    label: "Navatara Chakra report",
    description:
      "The Navatara tab on a birth chart: Tara analysis of Dasha lords and transits, warnings, and PDF export (web and mobile).",
    defaultMode: "FREE",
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
    if (isFeatureKey(key) && isFeatureMode(mode)) modes[key] = mode;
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
