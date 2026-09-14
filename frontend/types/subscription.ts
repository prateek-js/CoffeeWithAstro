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
  active: boolean;
  created_at: string;
  updated_at: string;
}
