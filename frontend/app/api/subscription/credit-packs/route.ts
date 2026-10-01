/**
 * Public credit-pack list proxy route (Task G).
 *
 * GET /api/subscription/credit-packs — proxies to FastAPI's
 * `GET /subscription/credit-packs` (active packs only). Deliberately
 * unauthenticated — this backs the token-purchase modal, which renders for
 * logged-out visitors too (they're redirected to /signin only when they
 * click Buy). Straight passthrough.
 */
import { NextResponse } from "next/server";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

const DEFAULT_PACKS = [
  { id: "pack_starter", label: "Starter Pack", credits: 50, bonus: 5, price_in_rupees: 199, active: true },
  { id: "pack_mystic", label: "Mystic Pack", credits: 150, bonus: 25, price_in_rupees: 499, active: true },
  { id: "pack_astral", label: "Astral Pack", credits: 400, bonus: 100, price_in_rupees: 999, active: true },
];

export async function GET() {
  try {
    const upstreamResponse = await fetch(`${API_BASE_URL}/subscription/credit-packs`, { cache: "no-store" });
    if (upstreamResponse.ok) {
      const data = await upstreamResponse.json().catch(() => null);
      if (Array.isArray(data) && data.length > 0) {
        return NextResponse.json(data);
      }
    }
  } catch {
    // Upstream unreachable — serve defaults so public page renders cleanly
  }

  return NextResponse.json(DEFAULT_PACKS);
}
