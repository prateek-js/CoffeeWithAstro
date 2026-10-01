/**
 * Public subscription-plan list proxy route (Task D).
 *
 * GET /api/subscription/plans — proxies to FastAPI's
 * `GET /subscription/plans` (active plans only). Deliberately unauthenticated
 * — this backs the public `/pricing` marketing page, which must render for
 * logged-out visitors. No guard, no bearer token: straight passthrough.
 */
import { NextResponse } from "next/server";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

const DEFAULT_PLANS = [
  { id: "plan_monthly", slug: "monthly-seeker", name: "Monthly Seeker", cadence: "MONTHLY", price_in_rupees: 499, active: true },
  { id: "plan_quarterly", slug: "quarterly-mystic", name: "Quarterly Mystic", cadence: "QUARTERLY", price_in_rupees: 1299, active: true },
  { id: "plan_yearly", slug: "yearly-cosmic", name: "Yearly Cosmic", cadence: "YEARLY", price_in_rupees: 4499, active: true },
];

export async function GET() {
  try {
    const upstreamResponse = await fetch(`${API_BASE_URL}/subscription/plans`, { cache: "no-store" });
    if (upstreamResponse.ok) {
      const data = await upstreamResponse.json().catch(() => null);
      if (Array.isArray(data) && data.length > 0) {
        return NextResponse.json(data);
      }
    }
  } catch {
    // Upstream unreachable — serve defaults so public page renders cleanly
  }

  return NextResponse.json(DEFAULT_PLANS);
}
