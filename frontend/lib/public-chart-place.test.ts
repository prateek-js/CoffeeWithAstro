import { resolveCityLevelPlace } from "./public-chart-place";

function fetchReturning(body: unknown, ok = true): { fn: jest.Mock; fetchImpl: typeof fetch } {
  const fn = jest.fn().mockResolvedValue({ ok, json: async () => body });
  return { fn, fetchImpl: fn as unknown as typeof fetch };
}

describe("resolveCityLevelPlace", () => {
  it("selects structured city and country from the bounded reverse request", async () => {
    const { fn, fetchImpl } = fetchReturning({
      display_name: "1 Private Road, Mumbai 400001, India",
      address: { road: "Private Road", postcode: "400001", city: "Mumbai", country: "India" },
    });
    await expect(resolveCityLevelPlace({ latitude: 19.076, longitude: 72.8777, fetchImpl }))
      .resolves.toEqual({ city: "Mumbai", country: "India", label: "Mumbai, India" });
    const url = new URL(fn.mock.calls[0][0]);
    expect(url.pathname).toBe("/reverse");
    expect(url.searchParams.get("format")).toBe("jsonv2");
    expect(url.searchParams.get("addressdetails")).toBe("1");
    expect(url.searchParams.get("layer")).toBe("address");
    expect(url.searchParams.get("zoom")).toBe("10");
    expect(fn.mock.calls[0][1].headers["User-Agent"]).toBe("CoffeeWithAstro/1.0");
  });

  it("falls back to town, then municipality", async () => {
    const town = fetchReturning({ address: { town: "Shimla", country: "India" } });
    await expect(resolveCityLevelPlace({ latitude: 31, longitude: 77, fetchImpl: town.fetchImpl }))
      .resolves.toMatchObject({ city: "Shimla" });
    const municipality = fetchReturning({ address: { municipality: "Bath", country: "United Kingdom" } });
    await expect(resolveCityLevelPlace({ latitude: 51, longitude: -2, fetchImpl: municipality.fetchImpl }))
      .resolves.toMatchObject({ city: "Bath" });
  });

  it.each([
    { address: { village: "Small Village", country: "India" } },
    { address: { suburb: "Andheri West", country: "India" } },
    { address: { road: "Private Road", postcode: "400001", country: "India" } },
    { display_name: "Mumbai, India", address: { country: "India" } },
    { address: { city: "Mumbai" } },
    { address: { city: "", country: "" } },
    { address: null },
    null,
  ])("fails closed rather than exposing a more precise or ambiguous place: %p", async (body) => {
    const { fetchImpl } = fetchReturning(body);
    await expect(resolveCityLevelPlace({ latitude: 19, longitude: 72, fetchImpl })).resolves.toBeNull();
  });

  it("returns null for upstream, malformed and coordinate failures", async () => {
    const nonOk = fetchReturning({}, false);
    await expect(resolveCityLevelPlace({ latitude: 19, longitude: 72, fetchImpl: nonOk.fetchImpl })).resolves.toBeNull();
    const throwing = jest.fn().mockRejectedValue(new Error("offline")) as unknown as typeof fetch;
    await expect(resolveCityLevelPlace({ latitude: 19, longitude: 72, fetchImpl: throwing })).resolves.toBeNull();
    const { fn, fetchImpl } = fetchReturning({ address: { city: "Mumbai", country: "India" } });
    await expect(resolveCityLevelPlace({ latitude: 91, longitude: 72, fetchImpl })).resolves.toBeNull();
    expect(fn).not.toHaveBeenCalled();
  });
});
