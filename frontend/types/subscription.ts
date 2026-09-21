/**
 * Types for the admin-configurable subscription-plan catalog (Task D).
 *
 * Mirrors `backend/app/schemas/subscription_plan.py::SubscriptionPlanResponse`
 * field-for-field (plain snake_case, no aliasing).
 */

export type PlanCadence = "MONTHLY" | "QUARTERLY" | "YEARLY";

export interface SubscriptionPlan {
  id: string;
  slug: string;
  name: string;
  cadence: PlanCadence;
  duration_days: number;
  price_in_rupees: number;
  credits?: number;
  active: boolean;
  created_at: string;
  updated_at: string;
}

/**
 * A purchasable token pack (Task G), as returned by the credit-pack
 * endpoints. Mirrors
 * `backend/app/schemas/credit_pack.py::CreditPackResponse` field-for-field
 * (plain snake_case, no aliasing). `id` doubles as the payment
 * `reference_id` at checkout.
 */
export interface CreditPack {
  id: string;
  label: string;
  credits: number;
  bonus: number;
  price_in_rupees: number;
  active: boolean;
  created_at: string;
  updated_at: string;
}
