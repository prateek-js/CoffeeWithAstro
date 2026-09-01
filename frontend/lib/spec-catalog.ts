/**
 * Spec catalog (plan.md Task 37).
 *
 * Analogous to the reference prototype's `WIREFRAME_SPEC_CATALOG`: one
 * entry per annotated surface, describing what the surface IS (UX intent),
 * what data plumbing it uses (API binding), and what its component
 * contract is (props schema). `SpecInspectorOverlay` renders these entries
 * on click; `data-spec-id` attributes on the annotated components key off
 * the `id` field below.
 *
 * Per the task's acceptance criterion, the catalog includes at least one
 * entry per new screen added in this chunk (Tasks 29/32/33/35): Daily
 * Brew, Synastry, Barista Chat, Prediction Engine, Coffee Cup Reader —
 * plus the Task 26 reskin primitives, which are the most frequently
 * re-inspected atoms.
 *
 * The `propsSchema` field is a lightweight, hand-maintained description of
 * each component's props (name + type summary), not a generated TypeScript
 * reflection — the goal is design-QA documentation, not type-level
 * guarantees, so a static structure keeps this file dependency-free and
 * trivially testable.
 */

export interface SpecProp {
  name: string;
  type: string;
  required: boolean;
  description?: string;
}

export interface SpecEntry {
  /** Stable id referenced by `data-spec-id` attributes in components. */
  id: string;
  /** Human name shown in the inspector. */
  name: string;
  /** Route/component file path, for orientation. */
  surface: string;
  /** UX intent: what this surface is FOR, in one or two sentences. */
  intent: string;
  /** API binding: backend/frontend endpoints this surface talks to. */
  apiBinding: string[];
  /** Component contract. */
  propsSchema: SpecProp[];
}

export const SPEC_CATALOG: SpecEntry[] = [
  {
    id: "daily-brew",
    name: "Daily Brew",
    surface: "app/dashboard/kundlis/[id]/daily-brew — components/daily-brew/DailyBrewView",
    intent:
      "Give the user one glanceable, personality-forward reading for today: roast profile, elemental energy split, and the most auspicious window of the day. It is the daily-return touchpoint that brings a user back into the app.",
    apiBinding: ["GET /api/daily-brew/[kundliId] (useDailyBrew hook)"],
    propsSchema: [
      { name: "kundliId", type: "string", required: true, description: "Kundli to brew today's profile for." },
    ],
  },
  {
    id: "synastry",
    name: "Synastry (Ashta Koota)",
    surface: "app/dashboard/kundlis/[id]/synastry — components/synastry/SynastryView",
    intent:
      "Compare two of the user's own kundlis via the 36-guna Ashta Koota system, surfacing per-guna scores, the total, and a verdict — the compatibility lens for pairing charts.",
    apiBinding: [
      "GET /api/kundli (partner options, via useSynastry)",
      "POST /api/synastry (compute, via useSynastry)",
    ],
    propsSchema: [
      { name: "kundliId", type: "string", required: true, description: "Subject kundli the comparison runs from." },
    ],
  },
  {
    id: "barista-chat",
    name: "Barista Chat",
    surface: "app/dashboard/kundlis/[id]/barista-chat — components/ai/ChatInterface",
    intent:
      "Conversational astrology assistant with a barista persona. Free questions first, then token spend; quota exhaustion routes into the token purchase flow instead of an error.",
    apiBinding: [
      "POST /api/ai/chat (useBaristaChat)",
      "Quota state (free_questions_remaining, token_balance) returned in each POST /api/ai/chat response body — no separate quota endpoint",
    ],
    propsSchema: [
      { name: "kundliId", type: "string", required: true, description: "Chat context kundli." },
    ],
  },
  {
    id: "prediction-engine",
    name: "Prediction Engine",
    surface: "app/dashboard/kundlis/[id]/predictions — components/predictions/PredictionView",
    intent:
      "On-demand category-scoped predictions (career, relationships, health, finances, spirituality) generated from the kundli, with a transit timeline and the same quota/token economics as Barista Chat.",
    apiBinding: [
      "POST /api/prediction (usePrediction)",
      "Quota state (free_questions_remaining, token_balance) returned in each POST /api/prediction response body — no separate quota endpoint",
    ],
    propsSchema: [
      { name: "kundliId", type: "string", required: true, description: "Kundli predictions are generated from." },
    ],
  },
  {
    id: "coffee-reader",
    name: "Coffee Cup Reader",
    surface: "app/dashboard/kundlis/[id]/coffee-reader — components/coffee/CoffeeReaderView",
    intent:
      "Upload a photo of a drank coffee cup and get a tasseography-style reading: detected symbols and an interpretation summary. The app's whimsical, image-driven differentiator.",
    apiBinding: [
      "POST /api/coffee-reading (multipart image upload, via useCoffeeReading)",
      "Quota state (free_questions_remaining, token_balance) returned in each POST /api/coffee-reading response body — no separate quota endpoint",
    ],
    propsSchema: [
      { name: "kundliId", type: "string", required: true, description: "Reading is attached to this kundli." },
    ],
  },
  {
    id: "ui-card",
    name: "Card primitive",
    surface: "components/ui/Card",
    intent:
      "The shared surface container from the Task 26 reskin. Token-backed so every card-shaped element re-themes with the active theme and (here) picks up the lo-fi wireframe treatment uniformly.",
    apiBinding: [],
    propsSchema: [
      { name: "hoverable", type: "boolean", required: false, description: "Adds a hover affordance for click-target cards." },
      { name: "children", type: "ReactNode", required: false },
    ],
  },
  {
    id: "ui-badge",
    name: "Badge primitive",
    surface: "components/ui/Badge",
    intent:
      "Token-backed pill label (neutral/primary/accent/success/warning/danger) replacing one-off hardcoded light/dark className pairs across rules, sentiment, and status pills.",
    apiBinding: [],
    propsSchema: [
      { name: "variant", type: "BadgeVariant", required: false, description: "Color role; defaults to neutral." },
      { name: "children", type: "ReactNode", required: false },
    ],
  },
  {
    id: "ui-button",
    name: "Button primitive",
    surface: "components/ui/Button",
    intent:
      "Token-backed action primitive from the Task 26 reskin; carries the lo-fi annotation for the shared CTA treatment.",
    apiBinding: [],
    propsSchema: [
      { name: "variant", type: "ButtonVariant", required: false },
      { name: "children", type: "ReactNode", required: false },
    ],
  },
];

export function getSpecEntry(id: string): SpecEntry | undefined {
  return SPEC_CATALOG.find((entry) => entry.id === id);
}
