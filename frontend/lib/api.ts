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

export interface PlaceSuggestion {
  label: string;
  lat: number;
  lng: number;
}

/**
 * Multi-result place suggestions from OpenStreetMap Nominatim, powering the
 * kundli form's location autocomplete.
 *
 * Called directly (not via the FastAPI backend) because the backend's
 * `POST /geocode` returns only a single top result, while a dropdown needs
 * several candidates. Same Nominatim User-Agent policy applies.
 *
 * Returns `[]` on any failure (network error, non-2xx, unparseable body) —
 * the autocomplete treats an empty list as "no suggestions" and the user
 * can still fall back to free-text entry, which the submit path geocodes
 * server-side as before.
 */
export async function suggestPlaces(
  query: string,
  limit = 5,
): Promise<PlaceSuggestion[]> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", String(limit));

  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "CoffeeWithAstro/1.0" },
      cache: "no-store",
    });

    if (!response.ok) {
      return [];
    }

    const results = (await response.json()) as Array<{
      lat: string;
      lon: string;
      display_name?: string;
    }>;

    return results.flatMap((result) => {
      const lat = Number.parseFloat(result.lat);
      const lng = Number.parseFloat(result.lon);
      if (Number.isNaN(lat) || Number.isNaN(lng)) {
        return [];
      }
      return [{ label: result.display_name ?? query, lat, lng }];
    });
  } catch {
    return [];
  }
}
