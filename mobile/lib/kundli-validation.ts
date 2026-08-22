/**
 * Shared validation for kundli create/update payloads.
 *
 * Ported verbatim from `frontend/lib/kundli-validation.ts` so the mobile
 * "new kundli" form (`app/(tabs)/kundlis/new.tsx`) shows the same inline
 * error copy as the web app before submitting — the server
 * (`frontend/app/api/kundli/route.ts`) remains the authoritative validator.
 */

export interface KundliInput {
  name: string;
  dateOfBirth: string; // ISO date string, e.g. "1990-05-12"
  timeOfBirth: string; // "HH:MM" 24-hour
  placeOfBirth: string;
}

export type KundliValidationErrors = Partial<Record<keyof KundliInput, string>>;

export interface KundliValidationResult {
  valid: boolean;
  errors: KundliValidationErrors;
}

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Validate a kundli input payload.
 *
 * When `partial` is true (used for edits), only the fields present on
 * `input` are validated — omitted fields are treated as "not being changed"
 * rather than as errors.
 */
export function validateKundliInput(
  rawInput: unknown,
  options: { partial?: boolean } = {},
): KundliValidationResult {
  const { partial = false } = options;
  const input = (rawInput ?? {}) as Record<string, unknown>;
  const errors: KundliValidationErrors = {};

  const hasField = (key: string) =>
    Object.prototype.hasOwnProperty.call(input, key);

  if (!partial || hasField("name")) {
    const name = input.name;
    if (typeof name !== "string" || name.trim().length === 0) {
      errors.name = "Name is required.";
    }
  }

  if (!partial || hasField("dateOfBirth")) {
    const dob = input.dateOfBirth;
    if (
      typeof dob !== "string" ||
      dob.trim().length === 0 ||
      Number.isNaN(new Date(dob).getTime())
    ) {
      errors.dateOfBirth = "A valid date of birth is required.";
    }
  }

  if (!partial || hasField("timeOfBirth")) {
    const tob = input.timeOfBirth;
    if (typeof tob !== "string" || !TIME_PATTERN.test(tob)) {
      errors.timeOfBirth = "Time of birth must be in HH:MM format.";
    }
  }

  if (!partial || hasField("placeOfBirth")) {
    const pob = input.placeOfBirth;
    if (typeof pob !== "string" || pob.trim().length < 2) {
      errors.placeOfBirth = "Place of birth must be at least 2 characters.";
    }
  }

  return { valid: Object.keys(errors).length === 0, errors };
}
