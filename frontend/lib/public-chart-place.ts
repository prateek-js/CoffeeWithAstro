export interface CityLevelPlace {
  city: string;
  country: string;
  label: string;
}

function shortText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 120 ? trimmed : null;
}

export async function resolveCityLevelPlace({
  latitude,
  longitude,
  fetchImpl = fetch,
}: {
  latitude: number;
  longitude: number;
  fetchImpl?: typeof fetch;
}): Promise<CityLevelPlace | null> {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;

  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("lat", String(latitude));
  url.searchParams.set("lon", String(longitude));
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("layer", "address");
  url.searchParams.set("zoom", "10");

  try {
    const response = await fetchImpl(url, {
      headers: { "User-Agent": "CoffeeWithAstro/1.0" },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const data = await response.json() as { address?: unknown } | null;
    if (!data || typeof data !== "object" ||
        !data.address || typeof data.address !== "object" || Array.isArray(data.address)) return null;
    const address = data.address as Record<string, unknown>;
    const city = shortText(address.city) ?? shortText(address.town) ?? shortText(address.municipality);
    const country = shortText(address.country);
    if (!city || !country) return null;
    return { city, country, label: `${city}, ${country}` };
  } catch {
    return null;
  }
}
