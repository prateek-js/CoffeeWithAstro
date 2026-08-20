"use client";

import type { ChangeEvent, ReactNode } from "react";

import type { ConditionType } from "@/types/rule-builder";

export interface ConditionFormValue {
  conditionType: string;
  params: Record<string, unknown>;
}

export interface ConditionFormProps {
  /** Available condition types, fetched from `GET /api/condition-types`. */
  conditionTypes: ConditionType[];
  value: ConditionFormValue;
  onChange: (value: ConditionFormValue) => void;
}

// The 9 classical grahas used throughout the Vedic computation layer (see
// `backend/app/astro/constants.py::PLANET_NAMES_ORDERED`). Ascendant/outer
// planets are intentionally excluded from these selectors — none of the 11
// initial condition checkers accept them as a `planet`/`planet1`/`planet2`
// param in any meaningful way.
const PLANETS = [
  "Sun",
  "Moon",
  "Mars",
  "Mercury",
  "Jupiter",
  "Venus",
  "Saturn",
  "Rahu",
  "Ketu",
];

// Mirrors `backend/app/astro/constants.py::SIGN_NAMES` (index 0 = Aries).
const SIGNS = [
  "Aries",
  "Taurus",
  "Gemini",
  "Cancer",
  "Leo",
  "Virgo",
  "Libra",
  "Scorpio",
  "Sagittarius",
  "Capricorn",
  "Aquarius",
  "Pisces",
];

// Mirrors `backend/app/astro/constants.py::NAKSHATRA_NAMES` (index 0 = Ashwini).
const NAKSHATRAS = [
  "Ashwini",
  "Bharani",
  "Krittika",
  "Rohini",
  "Mrigashira",
  "Ardra",
  "Punarvasu",
  "Pushya",
  "Ashlesha",
  "Magha",
  "Purva Phalguni",
  "Uttara Phalguni",
  "Hasta",
  "Chitra",
  "Swati",
  "Vishakha",
  "Anuradha",
  "Jyeshtha",
  "Mula",
  "Purva Ashadha",
  "Uttara Ashadha",
  "Shravana",
  "Dhanishtha",
  "Shatabhisha",
  "Purva Bhadrapada",
  "Uttara Bhadrapada",
  "Revati",
];

const HOUSES = Array.from({ length: 12 }, (_, i) => i + 1);
const PADAS = [1, 2, 3, 4];

const PLANET_STATES = ["exalted", "debilitated", "own_sign", "combust"];

// `backend/app/services/conditions/aspect.py`'s `_WESTERN_ASPECTS` keys.
const WESTERN_ASPECT_TYPES = ["conjunction", "sextile", "square", "trine", "opposition"];

const KP_LORD_TYPES = ["star_lord", "sub_lord", "sub_sub_lord"];

const inputClass = "rounded border border-black/15 px-2 py-1 text-sm dark:border-white/20";
const labelClass = "flex flex-col gap-1 text-xs font-medium";

/**
 * Renders the condition-type dropdown plus the parameter inputs specific to
 * the selected type. Params are held as an opaque `Record<string, unknown>`
 * (matching `condition_tree`'s LEAF node shape) — this component owns the
 * mapping from condition-type slug to the exact param keys each backend
 * checker in `backend/app/services/conditions/` expects.
 *
 * Custom, admin-defined condition types (requirements.md #21) that aren't
 * one of the 11 initial types fall back to a raw JSON textarea for `params`,
 * since this component has no generic param_schema-driven renderer (out of
 * scope for Task 15 — see task summary Deviations).
 */
export function ConditionForm({ conditionTypes, value, onChange }: ConditionFormProps) {
  function setConditionType(event: ChangeEvent<HTMLSelectElement>) {
    onChange({ conditionType: event.target.value, params: {} });
  }

  function setParam(key: string, paramValue: unknown) {
    onChange({ ...value, params: { ...value.params, [key]: paramValue } });
  }

  const params = value.params ?? {};

  return (
    <div className="flex flex-col gap-2" data-testid="condition-form">
      <label className={labelClass}>
        Condition type
        <select
          data-testid="condition-type-select"
          value={value.conditionType}
          onChange={setConditionType}
          className={inputClass}
        >
          <option value="">Select a condition type…</option>
          {conditionTypes.map((conditionType) => (
            <option key={conditionType.slug} value={conditionType.slug}>
              {conditionType.name}
            </option>
          ))}
        </select>
      </label>

      {renderParamFields(value.conditionType, params, setParam)}
    </div>
  );
}

function renderParamFields(
  conditionType: string,
  params: Record<string, unknown>,
  setParam: (key: string, value: unknown) => void,
): ReactNode {
  switch (conditionType) {
    case "planet_in_house":
      return (
        <>
          <PlanetSelect value={params.planet} onChange={(v) => setParam("planet", v)} paramKey="planet" />
          <NumberSelect
            label="House"
            paramKey="house"
            options={HOUSES}
            value={params.house}
            onChange={(v) => setParam("house", v)}
          />
          <StringSelect
            label="House type"
            paramKey="house_type"
            options={["natal", "chalit"]}
            value={(params.house_type as string) ?? "natal"}
            onChange={(v) => setParam("house_type", v)}
          />
        </>
      );

    case "planet_in_sign":
      return (
        <>
          <PlanetSelect value={params.planet} onChange={(v) => setParam("planet", v)} paramKey="planet" />
          <StringSelect
            label="Sign"
            paramKey="sign"
            options={SIGNS}
            value={(params.sign as string) ?? ""}
            onChange={(v) => setParam("sign", v)}
            placeholder="Select a sign…"
          />
        </>
      );

    case "planet_in_nakshatra":
      return (
        <>
          <PlanetSelect value={params.planet} onChange={(v) => setParam("planet", v)} paramKey="planet" />
          <StringSelect
            label="Nakshatra"
            paramKey="nakshatra"
            options={NAKSHATRAS}
            value={(params.nakshatra as string) ?? ""}
            onChange={(v) => setParam("nakshatra", v)}
            placeholder="Select a nakshatra…"
          />
        </>
      );

    case "planet_in_pada":
      return (
        <>
          <PlanetSelect value={params.planet} onChange={(v) => setParam("planet", v)} paramKey="planet" />
          <NumberSelect
            label="Pada"
            paramKey="pada"
            options={PADAS}
            value={params.pada}
            onChange={(v) => setParam("pada", v)}
          />
        </>
      );

    case "planet_state":
      return (
        <>
          <PlanetSelect value={params.planet} onChange={(v) => setParam("planet", v)} paramKey="planet" />
          <StringSelect
            label="State"
            paramKey="state"
            options={PLANET_STATES}
            value={(params.state as string) ?? ""}
            onChange={(v) => setParam("state", v)}
            placeholder="Select a state…"
          />
        </>
      );

    case "retrograde":
      return (
        <>
          <PlanetSelect value={params.planet} onChange={(v) => setParam("planet", v)} paramKey="planet" />
          <label className={labelClass}>
            Retrograde
            <select
              data-testid="param-retrograde"
              value={String(params.retrograde ?? true)}
              onChange={(event) => setParam("retrograde", event.target.value === "true")}
              className={inputClass}
            >
              <option value="true">Is retrograde</option>
              <option value="false">Is direct (not retrograde)</option>
            </select>
          </label>
        </>
      );

    case "aspect": {
      const aspectSystem = (params.aspectSystem as string) ?? "";
      return (
        <>
          <PlanetSelect
            label="Planet 1"
            value={params.planet1}
            onChange={(v) => setParam("planet1", v)}
            paramKey="planet1"
          />
          <PlanetSelect
            label="Planet 2"
            value={params.planet2}
            onChange={(v) => setParam("planet2", v)}
            paramKey="planet2"
          />
          <StringSelect
            label="Aspect system"
            paramKey="aspectSystem"
            options={["vedic", "western"]}
            value={aspectSystem}
            onChange={(v) => setParam("aspectSystem", v)}
          />
          {aspectSystem === "western" && (
            <StringSelect
              label="Aspect type"
              paramKey="aspectType"
              options={WESTERN_ASPECT_TYPES}
              value={(params.aspectType as string) ?? ""}
              onChange={(v) => setParam("aspectType", v || undefined)}
              placeholder="Any"
            />
          )}
        </>
      );
    }

    case "house_lord":
      return (
        <>
          <NumberSelect
            label="House (whose lord to check)"
            paramKey="house"
            options={HOUSES}
            value={params.house}
            onChange={(v) => setParam("house", v)}
          />
          <NumberSelect
            label="Lord must be placed in house"
            paramKey="placed_in_house"
            options={HOUSES}
            value={params.placed_in_house}
            onChange={(v) => setParam("placed_in_house", v)}
          />
        </>
      );

    case "kp_sublord": {
      const targetType = params.house !== undefined ? "house" : "planet";
      return (
        <>
          <PlanetSelect
            label="Expected lord"
            paramKey="lord"
            value={params.lord}
            onChange={(v) => setParam("lord", v)}
          />
          <StringSelect
            label="Lord type"
            paramKey="lord_type"
            options={KP_LORD_TYPES}
            value={(params.lord_type as string) ?? "sub_lord"}
            onChange={(v) => setParam("lord_type", v)}
          />
          <StringSelect
            label="Target"
            paramKey="target_type"
            options={["house", "planet"]}
            value={targetType}
            onChange={(v) => {
              if (v === "house") {
                setParam("planet", undefined);
                setParam("house", HOUSES[0]);
              } else {
                setParam("house", undefined);
                setParam("planet", PLANETS[0]);
              }
            }}
          />
          {targetType === "house" ? (
            <NumberSelect
              label="House cusp"
              paramKey="house"
              options={HOUSES}
              value={params.house}
              onChange={(v) => setParam("house", v)}
            />
          ) : (
            <PlanetSelect
              label="Planet"
              paramKey="planet"
              value={params.planet}
              onChange={(v) => setParam("planet", v)}
            />
          )}
        </>
      );
    }

    case "kp_significator":
      return (
        <>
          <NumberSelect
            label="House"
            paramKey="house"
            options={HOUSES}
            value={params.house}
            onChange={(v) => setParam("house", v)}
          />
          <PlanetSelect value={params.planet} onChange={(v) => setParam("planet", v)} paramKey="planet" />
        </>
      );

    case "yoga":
      return (
        <label className={labelClass}>
          Yoga name (for display only — not validated)
          <input
            data-testid="param-yogaName"
            type="text"
            value={(params.yogaName as string) ?? ""}
            onChange={(event) => setParam("yogaName", event.target.value)}
            className={inputClass}
          />
        </label>
      );

    case "":
      return null;

    default:
      // Unknown/custom condition type (requirements.md #21): fall back to a
      // raw JSON editor for params rather than a type-specific form.
      return (
        <label className={labelClass}>
          Params (raw JSON — no parameter form is defined for this custom
          condition type yet)
          <textarea
            data-testid="param-raw-json"
            defaultValue={JSON.stringify(params, null, 2)}
            onBlur={(event) => {
              try {
                const parsed = JSON.parse(event.target.value || "{}") as Record<string, unknown>;
                Object.entries(parsed).forEach(([k, v]) => setParam(k, v));
              } catch {
                // Leave params unchanged on invalid JSON — best-effort.
              }
            }}
            className={`${inputClass} h-24 font-mono`}
          />
        </label>
      );
  }
}

interface PlanetSelectProps {
  label?: string;
  paramKey: string;
  value: unknown;
  onChange: (value: string) => void;
}

function PlanetSelect({ label = "Planet", paramKey, value, onChange }: PlanetSelectProps) {
  return (
    <label className={labelClass}>
      {label}
      <select
        data-testid={`param-${paramKey}`}
        value={(value as string) ?? ""}
        onChange={(event) => onChange(event.target.value)}
        className={inputClass}
      >
        <option value="">Select a planet…</option>
        {PLANETS.map((planet) => (
          <option key={planet} value={planet}>
            {planet}
          </option>
        ))}
      </select>
    </label>
  );
}

interface NumberSelectProps {
  label: string;
  paramKey: string;
  options: number[];
  value: unknown;
  onChange: (value: number | undefined) => void;
}

/**
 * Re-selecting the blank "Select…" placeholder MUST clear the param rather
 * than pass through `Number("")`, which evaluates to `0` in JS — a valid-
 * looking but wrong value for every one of this form's numeric params
 * (`house`/`placed_in_house`/`pada`, all 1-based ranges with no `0` case in
 * any checker). Passing `undefined` here means `setParam` stores `undefined`
 * for that key, which `JSON.stringify` (used when POSTing/PATCHing the
 * serialized tree) drops from the object entirely — the key is omitted
 * rather than silently persisted as `0` (review iteration 1, Important #2).
 */
function NumberSelect({ label, paramKey, options, value, onChange }: NumberSelectProps) {
  return (
    <label className={labelClass}>
      {label}
      <select
        data-testid={`param-${paramKey}`}
        value={value === undefined || value === null ? "" : String(value)}
        onChange={(event) =>
          onChange(event.target.value === "" ? undefined : Number(event.target.value))
        }
        className={inputClass}
      >
        <option value="">Select…</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

interface StringSelectProps {
  label: string;
  paramKey: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

function StringSelect({
  label,
  paramKey,
  options,
  value,
  onChange,
  placeholder = "Select…",
}: StringSelectProps) {
  return (
    <label className={labelClass}>
      {label}
      <select
        data-testid={`param-${paramKey}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={inputClass}
      >
        {!options.includes(value) && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}
