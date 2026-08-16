/**
 * Server-side helpers for calling the FastAPI backend service.
 *
 * These are called from Next.js API route handlers (Node runtime), not from
 * client components — the FastAPI base URL and its request/response shapes
 * are backend implementation details that client code should not depend on
 * directly.
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export interface GeocodeResult {
  lat: number;
  lng: number;
  displayName: string;
}

/**
 * Resolve a place name to lat/lng coordinates via the FastAPI `POST /geocode`
 * endpoint.
 *
 * Returns `null` rather than throwing on any failure (network error, non-2xx
 * response, no results found) — callers should treat a `null` result as
 * "coordinates unresolved" and still persist the kundli without lat/lng
 * rather than blocking the create/update on the geocoding service being
 * reachable.
 */
export async function geocodePlace(place: string): Promise<GeocodeResult | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/geocode`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ place }),
    });

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as {
      lat: number;
      lng: number;
      display_name: string;
    };

    return { lat: data.lat, lng: data.lng, displayName: data.display_name };
  } catch {
    return null;
  }
}
