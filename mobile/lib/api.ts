/**
 * API client (Task 22).
 *
 * Two upstream services, both authenticated with the same short-lived
 * backend JWT minted at sign-in (`mobile/lib/auth.tsx`), sent as
 * `Authorization: Bearer <token>`:
 *
 *   - The Next.js web app (`WEB_API_URL`) for kundli CRUD — `/api/kundli`,
 *     `/api/kundli/[id]` (`frontend/app/api/kundli/route.ts`,
 *     `frontend/app/api/kundli/[id]/route.ts`). These routes now accept
 *     this header via `resolveSession` (`frontend/lib/resolve-session.ts`)
 *     in addition to the web app's own cookie session, so their existing
 *     ownership checks (`kundli.userId !== session.user.id` → 403) and
 *     free-tier limit (`kundli_limit_reached` 403, plan.md Task 20) apply
 *     identically to mobile callers.
 *
 *   - FastAPI (`FASTAPI_URL`) for chart data — called *directly*, with no
 *     Next.js proxy in between (unlike the web app's `/api/chart/[id]`
 *     proxy route, `frontend/app/api/chart/[id]/route.ts`).
 *
 *     Ownership note: FastAPI's chart endpoints (`backend/app/routers/
 *     chart.py`) enforce kundli ownership themselves — 404-before-403 on
 *     both `GET /chart/{kundli_id}` (closed in Task 38) and `POST /chart`
 *     (closed in the pre-deployment BOLA residual fix). The web app's
 *     proxy route additionally enforces the same check as defense in
 *     depth. Direct mobile calls to FastAPI are therefore subject to the
 *     same ownership enforcement as web callers.
 */
import { decryptChartPayload } from "@/lib/chart-crypto";
import {
  parseTransitSnapshot,
  type RawTransitSnapshot,
  type TransitSnapshot,
} from "@/lib/transit-snapshot";
import { FASTAPI_URL, WEB_API_URL } from "@/lib/config";
import { toChartData, type ChartData, type HouseSystem, type RawChartData } from "@/types/chart";
import type { EvaluateResults } from "@/types/evaluate";

export interface Kundli {
  id: string;
  userId: string;
  name: string;
  dateOfBirth: string;
  timeOfBirth: string;
  placeOfBirth: string;
  latitude: number | null;
  longitude: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface KundliInput {
  name: string;
  dateOfBirth: string;
  timeOfBirth: string;
  placeOfBirth: string;
}

export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, body: unknown, message?: string) {
    super(message ?? `Request failed with status ${status}`);
    this.status = status;
    this.body = body;
  }
}

/** `kundli_limit_reached` is surfaced as this error's `body.error`, matching `frontend/app/api/kundli/route.ts`. */
export function isKundliLimitReached(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 403 &&
    typeof error.body === "object" &&
    error.body !== null &&
    (error.body as Record<string, unknown>).error === "kundli_limit_reached"
  );
}

/**
 * Registered by `AuthProvider` (`mobile/lib/auth.tsx`) so that a 401 from
 * *any* call through `requestJson` — the short-lived backend token having
 * expired mid-session, not just at launch — forces the app back to the
 * sign-in screen instead of leaving every screen stuck on a generic "Failed
 * to load" error with no path back in. This is the promised-but-previously-
 * unimplemented behavior `auth.tsx`'s doc comment referred to (Task 22
 * review iteration 1, Critical finding).
 */
let onUnauthorized: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

async function requestJson<T>(
  url: string,
  token: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401) {
      onUnauthorized?.();
    }
    throw new ApiError(response.status, body);
  }
  return body as T;
}

// ---------------------------------------------------------------------------
// Kundli CRUD — Next.js web app
// ---------------------------------------------------------------------------

export function listKundlis(token: string): Promise<Kundli[]> {
  return requestJson<Kundli[]>(`${WEB_API_URL}/api/kundli`, token);
}

export function getKundli(token: string, id: string): Promise<Kundli> {
  return requestJson<Kundli>(`${WEB_API_URL}/api/kundli/${id}`, token);
}

export function createKundli(token: string, input: KundliInput): Promise<Kundli> {
  return requestJson<Kundli>(`${WEB_API_URL}/api/kundli`, token, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateKundli(
  token: string,
  id: string,
  input: Partial<KundliInput>,
): Promise<Kundli> {
  return requestJson<Kundli>(`${WEB_API_URL}/api/kundli/${id}`, token, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function deleteKundli(token: string, id: string): Promise<void> {
  await requestJson<void>(`${WEB_API_URL}/api/kundli/${id}`, token, {
    method: "DELETE",
  });
}

// ---------------------------------------------------------------------------
// Chart — FastAPI, direct (see this file's top-level doc comment)
// ---------------------------------------------------------------------------

/**
 * Bypasses `requestJson` — the response body is an AES-256-GCM-encrypted
 * binary blob (`backend/app/services/payload_crypto.py`), not JSON, so it
 * needs `arrayBuffer()` + `decryptChartPayload` instead of `.json()`. The
 * 401/`ApiError` handling below otherwise mirrors `requestJson` exactly, so
 * an expired token behaves the same as every other call in this file.
 */
export async function fetchChart(
  token: string,
  kundliId: string,
  houseSystem: HouseSystem = "P",
): Promise<ChartData> {
  const response = await fetch(
    `${FASTAPI_URL}/chart/${kundliId}?house_system=${houseSystem}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    if (response.status === 401) {
      onUnauthorized?.();
    }
    throw new ApiError(response.status, body);
  }

  const buf = await response.arrayBuffer();
  const raw = await decryptChartPayload<RawChartData>(buf, kundliId);
  return toChartData(raw);
}

/**
 * Today's transit chart for a kundli — TASK-034's data path. Goes to
 * FastAPI's `POST /chart` (direct, like `fetchChart` above) because only
 * POST accepts `transit_date`: the GET `/chart/{id}` endpoint hardcodes
 * `transit_date=None` (`backend/app/routers/chart.py`), and POST caches the
 * transit chart in its own (kundli, house_system, cache_date) slot so the
 * natal cache this app's other screens read stays untouched.
 *
 * Same encrypted-blob + 401 handling as `fetchChart`, minus the house-system
 * default duplication — callers pass today's ISO date (`YYYY-MM-DD`), which
 * the backend computes at local noon UTC.
 */
export async function fetchTransitChart(
  token: string,
  kundliId: string,
  transitDate: string,
  houseSystem: HouseSystem = "P",
): Promise<ChartData> {
  const response = await fetch(`${FASTAPI_URL}/chart`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      kundli_id: kundliId,
      house_system: houseSystem,
      transit_date: transitDate,
    }),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    if (response.status === 401) {
      onUnauthorized?.();
    }
    throw new ApiError(response.status, body);
  }

  const buf = await response.arrayBuffer();
  const raw = await decryptChartPayload<RawChartData>(buf, kundliId);
  return toChartData(raw);
}

/**
 * Backend Swiss Ephemeris snapshot for one simulated instant (the Transit
 * tab's "snap to accurate values" call): `GET /transit-snapshot/{kundli_id}`
 * on FastAPI directly, same encrypted-blob + 401 handling as `fetchChart`.
 * `timestamp` is unix seconds. The decrypted snake_case / 1-based-sign
 * payload is converted to the camelCase, 0-based `TransitSnapshot` here so
 * callers never see the wire shape.
 */
export async function fetchTransitSnapshot(
  token: string,
  kundliId: string,
  timestamp: number,
  houseSystem: HouseSystem = "P",
  signal?: AbortSignal,
): Promise<TransitSnapshot> {
  const response = await fetch(
    `${FASTAPI_URL}/transit-snapshot/${kundliId}?timestamp=${timestamp}&house_system=${houseSystem}`,
    { headers: { Authorization: `Bearer ${token}` }, signal },
  );

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    if (response.status === 401) {
      onUnauthorized?.();
    }
    throw new ApiError(response.status, body);
  }

  const buf = await response.arrayBuffer();
  const raw = await decryptChartPayload<RawTransitSnapshot>(buf, kundliId);
  return parseTransitSnapshot(raw);
}

// ---------------------------------------------------------------------------
// Rules browser (read-only) — FastAPI directly (TASK-046)
// ---------------------------------------------------------------------------

/**
 * Narrow shape of `GET /rules` entries. `condition_tree` is deliberately not
 * declared: FastAPI redacts it for admin rules, and no mobile screen reads or
 * renders any tree (the rule builder is out of scope on mobile). The server
 * also already drops PREMIUM admin rules for FREE callers, and the response
 * carries no `tier` field.
 */
export interface RuleData {
  id: string;
  user_id: string;
  name: string;
  category_id: string | null;
  sentiment: "positive" | "negative" | "neutral";
  strength: number;
  summary: string;
  is_admin_rule: boolean;
}

export interface CategoryData {
  id: string;
  name: string;
}

export function listRules(token: string): Promise<RuleData[]> {
  return requestJson<RuleData[]>(`${FASTAPI_URL}/rules`, token);
}

export function getRule(token: string, ruleId: string): Promise<RuleData> {
  return requestJson<RuleData>(`${FASTAPI_URL}/rules/${ruleId}`, token);
}

export function listCategories(token: string): Promise<CategoryData[]> {
  return requestJson<CategoryData[]>(`${FASTAPI_URL}/categories`, token);
}

// ---------------------------------------------------------------------------
// Rule evaluation — Next.js web app proxy (Task 23)
// ---------------------------------------------------------------------------

/**
 * Calls the Next.js proxy route (`frontend/app/api/evaluate/route.ts`),
 * *not* FastAPI's `/evaluate` directly — unlike `fetchChart` above, this
 * proxy already enforces kundli ownership locally (404/403, resolved via
 * Prisma before ever calling FastAPI; see the route's own docstring), so
 * calling it here avoids introducing the same BOLA/IDOR-shaped gap
 * `fetchChart` is documented as inheriting from calling FastAPI directly.
 */
export function evaluateRules(
  token: string,
  kundliId: string,
  divisionalChart: string,
): Promise<EvaluateResults> {
  return requestJson<EvaluateResults>(`${WEB_API_URL}/api/evaluate`, token, {
    method: "POST",
    body: JSON.stringify({ kundli_id: kundliId, divisional_chart: divisionalChart }),
  });
}

// ---------------------------------------------------------------------------
// Subscription — Next.js web app proxy (Task 23)
// ---------------------------------------------------------------------------

/**
 * Mirrors `frontend/app/api/subscription/route.ts`'s response shape exactly
 * (camelCase — see `backend/app/schemas/subscription.py`'s
 * `SubscriptionResponse`, which deliberately aliases to camelCase for this
 * one endpoint).
 */
export interface SubscriptionData {
  tier: "FREE" | "PREMIUM";
  tokenBalance: number;
  freeQuestionsUsed: number;
  /** Backend's authoritative free-question allowance (env-overridable there). */
  freeQuestionsLimit: number;
}

export function getSubscription(token: string): Promise<SubscriptionData> {
  return requestJson<SubscriptionData>(`${WEB_API_URL}/api/subscription`, token);
}

// ---------------------------------------------------------------------------
// Daily Brew / Synastry / Prediction — FastAPI, direct (Task 39)
// ---------------------------------------------------------------------------

/**
 * GET /daily-brew/{kundli_id} — Task 28's deterministic roast profile.
 * Mirrors `frontend/hooks/useDailyBrew.ts`'s `DailyBrewData` shape
 * (snake_case, exactly as FastAPI's `DailyBrewResponse` serializes it).
 * Note this is a **GET**, not a POST — the dispatch summary said POST, but
 * the backend router (`backend/app/routers/daily_brew.py`) only defines
 * GET.
 */
export interface DailyBrewData {
  kundli_id: string;
  generated_at: string;

  sun_sign: string;
  roast_archetype: string;
  flavor_notes: string[];

  moon_sign: string;
  energy_weather: string;

  mahadasha_lord: string;
  antardasha_lord: string;
  planetary_governor: string;

  current_hora_planet: string;
  current_hora_start: string;
  current_hora_end: string;
  hora_is_day: boolean;
  hora_fallback: boolean;

  auspicious_planet: string;
  auspicious_window_start: string;
  auspicious_window_end: string;
  auspicious_window_is_current: boolean;
}

export function getDailyBrew(token: string, kundliId: string): Promise<DailyBrewData> {
  return requestJson<DailyBrewData>(`${FASTAPI_URL}/daily-brew/${kundliId}`, token);
}

export interface PanchangData {
  kundli_id: string;
  date: string;
  tithi: string;
  tithi_num: number;
  nakshatra: string;
  nakshatra_num: number;
  yoga: string;
  yoga_num: number;
  current_hora: string;
  hora_start: string;
  hora_end: string;
  energy_barometers: {
    focus: number;
    creativity: number;
    serenity: number;
    vitality: number;
  };
}

export function getPanchang(token: string, kundliId: string, date?: string): Promise<PanchangData> {
  let url = `${FASTAPI_URL}/daily-brew/panchang?kundli_id=${kundliId}`;
  if (date) {
    url += `&date=${encodeURIComponent(date)}`;
  }
  return requestJson<PanchangData>(url, token);
}

export interface CurrentMoonPhase {
  phase_name: string;
  illumination_percent: number;
  age_days: number;
  paksha: string;
  sign: string;
  nakshatra: string;
  nakshatra_pada: number;
}

export interface UpcomingMoonPhase {
  phase_name: string;
  exact_timestamp: string;
  sign: string;
  ritual_note: string;
}

export interface MoonCycleData {
  date: string;
  current_phase: CurrentMoonPhase;
  upcoming_phases: UpcomingMoonPhase[];
}

/** Global, kundli-independent — mirrors `frontend/hooks/useMoonCycle.ts`'s `MoonCycleData` shape. */
export function getMoonCycle(token: string): Promise<MoonCycleData> {
  return requestJson<MoonCycleData>(`${FASTAPI_URL}/daily-brew/moon-cycle`, token);
}

/**
 * POST /synastry — Task 27's Ashta Koota (Guna Milan) computation between
 * two of the caller's own kundlis (`{kundli_id_a, kundli_id_b}`), matching
 * `frontend/hooks/useSynastry.ts`'s request shape.
 */
export interface SynastryFactor {
  score: number;
  max_score: number;
  insight: string;
}

export interface SynastryMoon {
  sign_name: string | null;
  nakshatra_name: string | null;
  pada: number | null;
}

export interface SynastryMoon {
  sign_name: string | null;
  nakshatra_name: string | null;
  pada: number | null;
}

/** TASK-006: the "Dual Blend" coffee synthesis — A's solar bean with B's lunar roast. */
export interface DualBlendData {
  bean_archetype: string;
  bean_flavor_notes: string[];
  roast_style: string;
  combined_note: string;
}

export interface SynastryData {
  kundli_id_a: string;
  kundli_id_b: string;
  moon_a: SynastryMoon;
  moon_b: SynastryMoon;
  breakdown: Record<string, SynastryFactor>;
  total_score: number;
  max_score: number;
  percentage: number;
  dual_blend?: DualBlendData | null;
}

export function postSynastry(
  token: string,
  kundliIdA: string,
  kundliIdB: string,
): Promise<SynastryData> {
  return requestJson<SynastryData>(`${FASTAPI_URL}/synastry`, token, {
    method: "POST",
    body: JSON.stringify({ kundli_id_a: kundliIdA, kundli_id_b: kundliIdB }),
  });
}

/**
 * POST /prediction — Task 33's Prediction Engine: the deterministic transit
 * timeline (real ingress list) plus the quota-gated AI narrative. A 402
 * `quota_exhausted` is thrown as `ApiError` and must be handled by the
 * caller (mobile's `UpgradePrompt`, matching web's TokenPurchaseModal
 * pattern — see `isQuotaExhausted`).
 */
export interface IngressEvent {
  planet: string;
  from_sign: string;
  to_sign: string;
  date: string;
  /** TASK-005: all | career | relationships | health */
  category: string;
}

export interface SadeSatiRemedy {
  brew_method: string;
  bean_origin: string;
  mineral_note: string;
}

export interface SadeSatiAnalysis {
  status: "sade_sati" | "dhaiya" | "neutral";
  phase: string;
  house_from_moon: number;
  narrative: string;
  phase_key?: string | null;
  phase_number?: number;
  severity?: number;
  moon_sign?: string;
  saturn_sign?: string;
  start_date?: string | null;
  end_date?: string | null;
  remedy?: SadeSatiRemedy | null;
}

export interface PredictionData {
  kundli_id: string;
  category: string;
  narrative: string;
  ingresses: IngressEvent[];
  highlights: string[];
  /** Task 46: which tier/model produced the report. */
  engine: "premium_thinking" | "free_lite";
  free_questions_remaining: number;
  token_balance: number;
  sade_sati?: SadeSatiAnalysis | null;
}

export function postPrediction(
  token: string,
  kundliId: string,
  category: string,
  question?: string,
): Promise<PredictionData> {
  return requestJson<PredictionData>(`${FASTAPI_URL}/prediction`, token, {
    method: "POST",
    body: JSON.stringify({
      kundli_id: kundliId,
      category,
      ...(question?.trim() ? { question: question.trim() } : {}),
    }),
  });
}

/**
 * POST /ai/chat — Task 31/42's "Barista Astro AI" chat. Request
 * `{kundli_id, message, conversation_history?, mode?}` (see
 * `backend/app/schemas/ai_chat.py`); the response carries the reply, the
 * mode marker ("instant" | "thinking"), and the updated quota state.
 *
 * Modes (Task 42 / Amendment 7): "instant" is the direct-Gemini behavior
 * available to all users (free allowance, then purchased tokens);
 * "thinking" is premium-only regardless of token balance — a FREE-tier
 * user requesting it gets a 403 `thinking_upgrade_required` up-sell
 * rejection (even with a positive token balance), which callers must
 * surface as the Thinking up-sell prompt.
 *
 * A 402 `quota_exhausted` (or 403/404) is thrown as `ApiError` — the
 * caller must handle `isQuotaExhausted` and show the subscribe-or-buy-
 * tokens prompt.
 */
export type ChatMode = "instant" | "thinking";

/** TASK-007 persona axis — independent of ChatMode (tone, not depth). */
export type ChatPersona = "holistic" | "vedic_kundli" | "coffee_alchemy";

export interface ChatHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatResponseData {
  reply: string;
  mode: ChatMode;
  persona: ChatPersona;
  free_questions_remaining: number;
  token_balance: number;
}

export function postAiChat(
  token: string,
  kundliId: string,
  message: string,
  conversationHistory?: ChatHistoryMessage[],
  mode: ChatMode = "instant",
  persona: ChatPersona = "holistic",
): Promise<ChatResponseData> {
  return requestJson<ChatResponseData>(`${FASTAPI_URL}/ai/chat`, token, {
    method: "POST",
    body: JSON.stringify({
      kundli_id: kundliId,
      message,
      mode,
      persona,
      ...(conversationHistory?.length ? { conversation_history: conversationHistory } : {}),
    }),
  });
}

/**
 * POST /ai/chat — TASK-023/025's generic (kundli-less) Assistant chat:
 * same endpoint as `postAiChat`, but `kundli_id` is omitted so the backend
 * skips chart generation and the hard premium gate, forcing `persona` to
 * "holistic" server-side. Available to FREE users under the shared
 * free-question quota; "thinking" mode is still premium-only regardless of
 * token balance (403 `thinking_upgrade_required`).
 */
export function postGeneralChat(
  token: string,
  message: string,
  conversationHistory?: ChatHistoryMessage[],
  mode: ChatMode = "instant",
  persona: ChatPersona = "holistic",
): Promise<ChatResponseData> {
  return requestJson<ChatResponseData>(`${FASTAPI_URL}/ai/chat`, token, {
    method: "POST",
    body: JSON.stringify({
      message,
      mode,
      persona,
      ...(conversationHistory?.length ? { conversation_history: conversationHistory } : {}),
    }),
  });
}

/** A purchasable credit pack, as served by `GET /api/subscription/credit-packs`. */
export interface CreditPackData {
  id: string;
  label: string;
  credits: number;
  bonus: number;
  price_in_rupees: number;
  active: boolean;
}

/**
 * GET /api/subscription/credit-packs — Task G: fetches the live,
 * admin-configurable pack catalog from the web app's unauthenticated proxy
 * (`frontend/app/api/subscription/credit-packs/route.ts`), replacing the
 * deleted hardcoded `CREDIT_PACKS` mirror of the backend's old in-memory
 * list. Active packs only.
 */
export function fetchCreditPacks(): Promise<CreditPackData[]> {
  return fetch(`${WEB_API_URL}/api/subscription/credit-packs`).then(
    (response) => {
      if (!response.ok) {
        throw new ApiError(response.status, null);
      }
      return response.json() as Promise<CreditPackData[]>;
    },
  );
}

/**
 * A purchasable subscription plan (TASK-029), mirroring
 * `frontend/types/subscription.ts::SubscriptionPlan` field-for-field
 * (plain snake_case, no aliasing).
 */
export interface SubscriptionPlanData {
  id: string;
  slug: string;
  name: string;
  cadence: "MONTHLY" | "QUARTERLY" | "YEARLY";
  duration_days: number;
  price_in_rupees: number;
  credits?: number;
  active: boolean;
  created_at: string;
  updated_at: string;
}

/**
 * GET /api/subscription/plans — TASK-029: fetches the live,
 * admin-configurable plan catalog from the web app's unauthenticated proxy
 * (`frontend/app/api/subscription/plans/route.ts`). Active plans only.
 */
export function getSubscriptionPlans(): Promise<SubscriptionPlanData[]> {
  return fetch(`${WEB_API_URL}/api/subscription/plans`).then((response) => {
    if (!response.ok) {
      throw new ApiError(response.status, null);
    }
    return response.json() as Promise<SubscriptionPlanData[]>;
  });
}

/**
 * POST /api/payments/initiate — the checkout entry point shared with web
 * (`frontend/app/api/payments/initiate/route.ts`, which accepts the mobile
 * bearer token). The price is computed server-side from `kind` +
 * `referenceId` (plan slug or credit-pack id); the optional discount code is
 * validated there (422 `invalid_discount_code` on a bad one). Resolve the
 * returned payment with `getPaymentStatus` — see `lib/checkout.ts`.
 */
export type PaymentKind = "subscription_plan" | "credit_pack";

export function initiatePayment(
  token: string,
  input: { kind: PaymentKind; referenceId: string; discountCode?: string },
): Promise<InitiatePaymentResponseData> {
  const code = input.discountCode?.trim();
  return requestJson<InitiatePaymentResponseData>(`${WEB_API_URL}/api/payments/initiate`, token, {
    method: "POST",
    body: JSON.stringify({
      kind: input.kind,
      reference_id: input.referenceId,
      ...(code ? { discount_code: code } : {}),
    }),
  });
}

/**
 * TASK-030: admin-configurable free-tier kundli cap, mirroring
 * `frontend/lib/app-settings.ts::getMaxFreeKundlis`'s return shape.
 */
export interface AppSettingsData {
  maxFreeKundlis: number;
}

/**
 * GET /api/settings — TASK-030: fetches the live `maxFreeKundlis` value from
 * the web app's unauthenticated proxy (`frontend/app/api/settings/route.ts`),
 * so mobile can show a proactive "X / Y Free Charts Used" counter instead of
 * only reacting to the `kundli_limit_reached` 403.
 */
export function getAppSettings(): Promise<AppSettingsData> {
  return fetch(`${WEB_API_URL}/api/settings`).then((response) => {
    if (!response.ok) {
      throw new ApiError(response.status, null);
    }
    return response.json() as Promise<AppSettingsData>;
  });
}

/**
 * GET /api/feature-flags — TASK-039: the resolved mode of every runtime
 * feature flag, from the web app's unauthenticated route
 * (`frontend/app/api/feature-flags/route.ts`). `flags` is validated against
 * the local registry by `resolveFeatureModes` before use, so it is typed
 * `unknown` here.
 */
export function getFeatureFlags(): Promise<{ flags: unknown }> {
  return fetch(`${WEB_API_URL}/api/feature-flags`, {
    headers: { "Cache-Control": "no-cache" },
  }).then((response) => {
    if (!response.ok) {
      throw new ApiError(response.status, null);
    }
    return response.json() as Promise<{ flags: unknown }>;
  });
}

// ---------------------------------------------------------------------------
// 3D Celestial Chart Viewer access + purchase (TASK-031c)
// ---------------------------------------------------------------------------

/**
 * GET /three-d-chart/access/{kundli_id} — called directly against FastAPI
 * (not the web proxy): the endpoint self-enforces 404-before-403 kundli
 * ownership server-side (`backend/app/routers/three_d_chart.py`), so no
 * additional proxy-level check is needed. Response is camelCase —
 * `ThreeDChartAccessResponse` aliases every field (`Field(alias="hasAccess")`
 * etc.) and FastAPI serializes by alias.
 */
export interface ThreeDChartAccessData {
  hasAccess: boolean;
  expiresAt: string | null;
  priceInRupees: number;
  durationDays: number;
  isPremium: boolean;
}

export function getThreeDChartAccess(
  token: string,
  kundliId: string,
): Promise<ThreeDChartAccessData> {
  return requestJson<ThreeDChartAccessData>(
    `${FASTAPI_URL}/three-d-chart/access/${kundliId}`,
    token,
  );
}

/**
 * POST /api/three-d-chart/purchase/{kundli_id} — routed through the web
 * proxy (`frontend/app/api/three-d-chart/purchase/[id]/route.ts`), NOT
 * FastAPI directly: the generic `/payments/initiate` endpoint it forwards to
 * does not verify caller ownership of `reference_id`, so the proxy's own
 * Prisma-level ownership check on `kundli_id` is what makes this call safe.
 * Response is plain snake_case (`InitiatePaymentResponse`, no aliasing).
 */
export interface InitiatePaymentResponseData {
  payment_id: string;
  status: "PENDING" | "SUCCEEDED" | "FAILED";
  kind: string;
  reference_id: string;
  amount_in_rupees: number;
  redirect_url: string;
  discount_code: string | null;
}

export function purchaseThreeDChartAccess(
  token: string,
  kundliId: string,
): Promise<InitiatePaymentResponseData> {
  return requestJson<InitiatePaymentResponseData>(
    `${WEB_API_URL}/api/three-d-chart/purchase/${kundliId}`,
    token,
    { method: "POST", body: JSON.stringify({}) },
  );
}

/**
 * GET /payments/{payment_id}/status — called directly against FastAPI: this
 * endpoint self-enforces ownership via the payment's own `user_id`
 * (`payment_service.get_payment_for_user`), 404ing identically for a missing
 * or not-owned payment id, so no proxy-level check is needed.
 */
export interface PaymentStatusData {
  payment_id: string;
  status: "PENDING" | "SUCCEEDED" | "FAILED";
  kind: string;
  reference_id: string;
  amount_in_rupees: number;
}

export function getPaymentStatus(
  token: string,
  paymentId: string,
): Promise<PaymentStatusData> {
  return requestJson<PaymentStatusData>(`${FASTAPI_URL}/payments/${paymentId}/status`, token);
}

/**
 * POST /coffee-reading — Task 34's Coffee Cup Reader: multipart upload of
 * `kundli_id` (form field) + an image file (JPEG/PNG, ≤5MB — 422 on
 * violation), answered with the vision model's tasseography reading plus
 * the updated quota state. The image is memory-only end to end: it is read
 * into a local `blob:` URI by expo-image-picker, read into a `Uint8Array`
 * here, and never persisted anywhere on the device.
 */
export interface CoffeeSymbolReading {
  symbol: string;
  meaning: string;
  zone?: "Rim" | "Body" | "Base";
}

export interface CoffeeReadingData {
  kundli_id: string;
  symbols: CoffeeSymbolReading[];
  summary: string;
  free_questions_remaining: number;
  token_balance: number;
}

export function postCoffeeReading(
  token: string,
  kundliId: string,
  imageUri: string,
  mimeType: "image/jpeg" | "image/png",
  fileName: string,
): Promise<CoffeeReadingData> {
  // RN's FormData uses `{ uri, name, type }` for file parts — same shape
  // the web proxy's multipart upload uses. `requestJson` would set a
  // JSON Content-Type header, so this call uses raw `fetch` instead to let
  // RN generate the multipart boundary automatically.
  const formData = new FormData();
  formData.append("kundli_id", kundliId);
  // RN's Blob-less FormData file part — the standard expo-image-picker →
  // multipart upload pattern (uri + name + type).
  formData.append("image", {
    uri: imageUri,
    name: fileName,
    type: mimeType,
  } as unknown as Blob);

  return fetch(`${FASTAPI_URL}/coffee-reading`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  }).then(async (response) => {
    if (response.status === 401) {
      onUnauthorized?.();
    }
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      throw new ApiError(response.status, body);
    }
    return body as CoffeeReadingData;
  });
}

/** True when an `ApiError` is FastAPI's 402 quota-exhausted response (`HTTPException` serializes as `{"detail": ...}`). */
export function isQuotaExhausted(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 402 &&
    typeof error.body === "object" &&
    error.body !== null &&
    String((error.body as Record<string, unknown>).detail ?? "").includes("quota_exhausted")
  );
}

// ---------------------------------------------------------------------------
// Dream Interpreter (TASK-010, Swapna Prasna) — FastAPI directly
// ---------------------------------------------------------------------------

/**
 * POST /dream/interpret — TASK-010's AI Dream Interpreter: a Swapna Prasna
 * reading cast for the dream moment (dream text + datetime + location),
 * answered with the Yama of Night context, the AI interpretation, omens,
 * and remedy plus the updated quota state. Optional `kundli_id` enriches
 * the prompt with natal Moon + current dasha (ownership enforced
 * server-side). A 402 `quota_exhausted` is thrown as `ApiError` and must
 * be handled by the caller via `isQuotaExhausted` (UpgradePrompt).
 */
export interface DreamYamaInfo {
  yama_number: number;
  yama_name: string;
  night_start: string;
  night_end: string;
  yama_start: string;
  yama_end: string;
  is_daytime: boolean;
  fallback: boolean;
}

export interface DreamInterpretData {
  yama: DreamYamaInfo;
  interpretation: string;
  omens: string[];
  remedy: string | null;
  kundli_enriched: boolean;
  free_questions_remaining: number;
  token_balance: number;
}

export type DreamerRole = "ordinary" | "scholar_priest" | "ruler_leader";

export function postDreamInterpret(
  token: string,
  input: {
    dream_text: string;
    dream_datetime: string;
    location: string;
    kundli_id?: string;
    daytime_dream?: boolean;
    recalled_late?: boolean;
    after_nightmare?: boolean;
    sick?: boolean;
    dreamer_role?: DreamerRole;
  },
): Promise<DreamInterpretData> {
  return requestJson<DreamInterpretData>(`${FASTAPI_URL}/dream/interpret`, token, {
    method: "POST",
    body: JSON.stringify({
      dream_text: input.dream_text,
      dream_datetime: input.dream_datetime,
      location: input.location,
      ...(input.kundli_id ? { kundli_id: input.kundli_id } : {}),
      daytime_dream: input.daytime_dream ?? false,
      recalled_late: input.recalled_late ?? false,
      after_nightmare: input.after_nightmare ?? false,
      sick: input.sick ?? false,
      dreamer_role: input.dreamer_role ?? "ordinary",
    }),
  });
}
