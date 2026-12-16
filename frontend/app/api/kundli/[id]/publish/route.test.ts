import { NextRequest } from "next/server";
import type { RawChartData, RawChartPlanet } from "@/types/chart";

jest.mock("@/lib/research-access", () => ({ resolveResearchAccess: jest.fn() }));
jest.mock("@/lib/resolve-session", () => ({ resolveSession: jest.fn() }));
jest.mock("@/lib/backend-token", () => ({ getBackendToken: jest.fn() }));
jest.mock("@/lib/chart-crypto", () => ({ decryptChartPayload: jest.fn() }));
jest.mock("@/lib/public-chart-place", () => ({ resolveCityLevelPlace: jest.fn() }));
jest.mock("@/lib/api", () => ({ geocodePlace: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    kundli: { findUnique: jest.fn() },
    publicChart: { findUnique: jest.fn() },
    $transaction: jest.fn(),
  },
}));

import { resolveResearchAccess } from "@/lib/research-access";
import { resolveSession } from "@/lib/resolve-session";
import { getBackendToken } from "@/lib/backend-token";
import { decryptChartPayload } from "@/lib/chart-crypto";
import { resolveCityLevelPlace } from "@/lib/public-chart-place";
import { geocodePlace } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { DELETE, POST } from "./route";

const access = resolveResearchAccess as jest.Mock;
const session = resolveSession as jest.Mock;
const backendToken = getBackendToken as jest.Mock;
const decrypt = decryptChartPayload as jest.Mock;
const reverseCity = resolveCityLevelPlace as jest.Mock;
const geocode = geocodePlace as jest.Mock;
const findKundli = prisma.kundli.findUnique as jest.Mock;
const findPublicOutside = prisma.publicChart.findUnique as jest.Mock;
const transaction = prisma.$transaction as jest.Mock;
const txFind = jest.fn();
const txCreate = jest.fn();
const txDeleteMany = jest.fn();
const eventCreate = jest.fn();
const txKundliFind = jest.fn();
const txKundliUpdate = jest.fn();
const tx = {
  kundli: { findUnique: txKundliFind, update: txKundliUpdate },
  publicChart: { findUnique: txFind, create: txCreate, deleteMany: txDeleteMany },
  publicChartEvent: { create: eventCreate },
};

function planet(overrides: Partial<RawChartPlanet>): RawChartPlanet {
  return {
    planet_id: 1, name: "Moon", longitude: 45.123, sign_index: 1, sign_name: "Taurus",
    degree_in_sign: 15.123, nakshatra_index: 3, nakshatra_name: "Rohini", pada: 2,
    retrograde: false, speed: 12, ...overrides,
  };
}

const rawChart: RawChartData = {
  kundli_id: "k1", house_system: "P",
  planets: [
    planet({ planet_id: 0, name: "Ascendant", sign_index: 0, sign_name: "Aries" }),
    planet({ name: "Moon" }),
  ],
  house_cusps: { cusps: [], ascendant: 0, mc: 0, house_system: "P", fallback: false },
  divisional_charts: {}, dashas: { dashas: [{ lord: "Moon", start_date: "1990-01-01", end_date: "2000-01-01" }] },
  kp_cusps: [], kp_planet_sublords: [], kp_significators: {},
  chalit: [
    { planet: "Ascendant", natal_house: 1, chalit_house: 1 },
    { planet: "Moon", natal_house: 2, chalit_house: 2 },
  ],
};

const owned = {
  id: "k1", userId: "user-1", name: "Private person",
  dateOfBirth: new Date("1990-01-01T00:00:00Z"), timeOfBirth: "06:30",
  placeOfBirth: "Private complete address", latitude: 19.076, longitude: 72.8777,
  publicChart: null,
  publicationGeneration: 0,
};

function request(method: "POST" | "DELETE", body?: unknown, crossOrigin = false) {
  return new NextRequest("http://localhost/api/kundli/k1/publish", {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(crossOrigin ? { Origin: "https://evil.example" } : {}),
    },
    body: method === "POST" ? JSON.stringify(body ?? { consent: true, captionVersion: 1 }) : undefined,
  });
}

const params = { params: Promise.resolve({ id: "k1" }) };

describe("kundli publication", () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    access.mockResolvedValue({ ok: true, userId: "user-1", role: "USER" });
    session.mockResolvedValue({ user: { id: "user-1", role: "USER" } });
    backendToken.mockResolvedValue("backend-token");
    decrypt.mockResolvedValue(rawChart);
    reverseCity.mockResolvedValue({ city: "Mumbai", country: "India", label: "Mumbai, India" });
    geocode.mockResolvedValue({ lat: 19.076, lng: 72.8777, displayName: "private address" });
    findKundli.mockResolvedValue(owned);
    txFind.mockResolvedValue(null);
    txKundliFind.mockResolvedValue(owned);
    txKundliUpdate.mockResolvedValue(owned);
    txCreate.mockResolvedValue({ id: "public-1" });
    txDeleteMany.mockResolvedValue({ count: 1 });
    eventCreate.mockResolvedValue({ id: "event-1" });
    transaction.mockImplementation((callback: (client: typeof tx) => unknown) => callback(tx));
    fetchMock = jest.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new Uint8Array([1]).buffer });
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it("rejects cross-origin mutation before access work", async () => {
    const response = await POST(request("POST", undefined, true), params);
    expect(response.status).toBe(403);
    expect(access).not.toHaveBeenCalled();
  });

  it("enforces astrologer/publish access before reading the kundli", async () => {
    access.mockResolvedValue({ ok: false, status: 403, reason: "astrologer_profile_required" });
    const response = await POST(request("POST"), params);
    expect(response.status).toBe(403);
    expect(findKundli).not.toHaveBeenCalled();
  });

  it.each([{}, { consent: false, captionVersion: 1 }, { consent: 1, captionVersion: 1 }])("requires exact consent: %p", async (body) => {
    const response = await POST(request("POST", body), params);
    expect(response.status).toBe(422);
    expect(findKundli).not.toHaveBeenCalled();
  });

  it("rejects an old caption without publishing", async () => {
    const response = await POST(request("POST", { consent: true, captionVersion: 0 }), params);
    expect(response.status).toBe(409);
    expect(findKundli).not.toHaveBeenCalled();
  });

  it("keeps unknown 404 and other-owner 403 semantics", async () => {
    findKundli.mockResolvedValueOnce(null);
    expect((await POST(request("POST"), params)).status).toBe(404);
    findKundli.mockResolvedValueOnce({ ...owned, userId: "someone-else" });
    expect((await POST(request("POST"), params)).status).toBe(403);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("publishes reduced data and one event without exposing exact coordinates or owner identity", async () => {
    const response = await POST(request("POST"), params);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ publicChartId: "public-1", label: expect.stringMatching(/^Chart /) });
    expect(fetchMock).toHaveBeenCalledWith("http://localhost:8000/chart/k1?house_system=P", expect.objectContaining({
      headers: { Authorization: "Bearer backend-token" },
    }));
    expect(decrypt).toHaveBeenCalledWith(expect.any(ArrayBuffer), "k1");
    expect(txCreate).toHaveBeenCalledTimes(1);
    expect(eventCreate).toHaveBeenCalledTimes(1);
    expect(eventCreate.mock.calls[0][0].data).toMatchObject({
      userId: "user-1", kundliId: "k1", action: "PUBLISH", captionVersion: 1,
    });
    expect(JSON.stringify(txCreate.mock.calls[0][0])).not.toContain("72.8777");
    expect(JSON.stringify(txCreate.mock.calls[0][0])).not.toContain("Private person");
  });

  it("returns an existing snapshot without fetching or writing another event", async () => {
    findKundli.mockResolvedValue({ ...owned, publicChart: { id: "existing-public" } });
    const response = await POST(request("POST"), params);
    expect(await response.json()).toEqual({ publicChartId: "existing-public", label: expect.stringMatching(/^Chart /) });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
    expect(eventCreate).not.toHaveBeenCalled();
  });

  it("collapses a concurrent create conflict to one row and one event", async () => {
    findKundli.mockResolvedValue({ ...owned, publicChart: null });
    txCreate.mockResolvedValueOnce({ id: "public-race" }).mockRejectedValueOnce({ code: "P2002" });
    findPublicOutside.mockResolvedValue({ id: "public-race" });
    const [first, second] = await Promise.all([
      POST(request("POST"), params),
      POST(request("POST"), params),
    ]);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(txCreate).toHaveBeenCalledTimes(2);
    expect(eventCreate).toHaveBeenCalledTimes(1);
  });

  it("creates nothing when the chart backend fails", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 });
    expect((await POST(request("POST"), params)).status).toBe(502);
    expect(transaction).not.toHaveBeenCalled();
    expect(eventCreate).not.toHaveBeenCalled();
  });

  it("fails closed when structured city resolution is unavailable", async () => {
    reverseCity.mockResolvedValue(null);
    expect((await POST(request("POST"), params)).status).toBe(422);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("resolves missing coordinates transiently without persisting them", async () => {
    findKundli.mockResolvedValue({ ...owned, latitude: null, longitude: null });
    await POST(request("POST"), params);
    expect(geocode).toHaveBeenCalledWith("Private complete address");
    expect(reverseCity).toHaveBeenCalledWith({ latitude: 19.076, longitude: 72.8777 });
    expect(JSON.stringify(txCreate.mock.calls[0][0])).not.toContain("19.076");
  });

  it("rejects a delayed publish when birth data advanced the source generation", async () => {
    txKundliFind.mockResolvedValue({ ...owned, publicationGeneration: 1 });
    const response = await POST(request("POST"), params);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "publication_source_changed" });
    expect(txCreate).not.toHaveBeenCalled();
    expect(eventCreate).not.toHaveBeenCalled();
  });

  it("advances the generation when an owner revokes an already private chart", async () => {
    const response = await DELETE(request("DELETE"), params);
    expect(response.status).toBe(204);
    expect(txKundliUpdate).toHaveBeenCalledWith({
      where: { id: "k1" },
      data: { publicationGeneration: { increment: 1 } },
    });
    expect(eventCreate).not.toHaveBeenCalled();
  });

  it("lets a GENERAL owner revoke while HIDDEN, without the research access helper", async () => {
    access.mockResolvedValue({ ok: false, status: 403, reason: "feature_disabled" });
    session.mockResolvedValue({ user: { id: "user-1", role: "USER", profileType: "GENERAL" } });
    findKundli.mockResolvedValue({ ...owned, publicChart: { id: "public-owned" } });
    const response = await DELETE(request("DELETE"), params);
    expect(response.status).toBe(204);
    expect(access).not.toHaveBeenCalled();
    expect(txDeleteMany).toHaveBeenCalledWith({ where: { id: "public-owned" } });
    expect(eventCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "UNPUBLISH" }) });
  });

  it("keeps owner-only DELETE enforcement and makes repeat revocation idempotent", async () => {
    findKundli.mockResolvedValue({ ...owned, userId: "another-owner", publicChart: { id: "other-public" } });
    expect((await DELETE(request("DELETE"), params)).status).toBe(403);
    findKundli.mockResolvedValue({ ...owned, publicChart: null });
    expect((await DELETE(request("DELETE"), params)).status).toBe(204);
    expect(eventCreate).not.toHaveBeenCalled();
  });
});
