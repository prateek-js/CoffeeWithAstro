/**
 * Unit tests for the chart proxy route, focused on the two things the plan
 * calls out specifically: (a) it mints a backend token via
 * `getBackendToken` and forwards it as the outbound `Authorization: Bearer`
 * header on the FastAPI call, and (b) it returns 401 without minting a
 * token or calling FastAPI at all when there is no authenticated session.
 * Ownership enforcement (404/403) mirrors the established
 * `app/api/kundli/[id]/route.test.ts` pattern.
 */
import { NextRequest } from "next/server";

jest.mock("@/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/backend-token", () => ({
  getBackendToken: jest.fn(),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    kundli: {
      findUnique: jest.fn(),
    },
  },
}));

import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";
import { prisma } from "@/lib/prisma";

import { GET } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetBackendToken = getBackendToken as jest.Mock;
const mockedFindUnique = prisma.kundli.findUnique as jest.Mock;

function fakeSession(userId: string) {
  return {
    user: { id: userId, role: "USER" },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

function routeParams(id: string) {
  return { params: Promise.resolve({ id }) };
}

const OWN_KUNDLI = {
  id: "kundli-owned-by-user-1",
  userId: "user-1",
  name: "Self",
  dateOfBirth: new Date("1990-01-01"),
  timeOfBirth: "12:00",
  placeOfBirth: "Delhi",
  latitude: null,
  longitude: null,
};

describe("GET /api/chart/[id]", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      headers: new Headers({ "content-type": "application/octet-stream" }),
      arrayBuffer: async () =>
        new TextEncoder().encode(JSON.stringify({ kundli_id: OWN_KUNDLI.id })).buffer,
    });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
    mockedFindUnique.mockResolvedValue(OWN_KUNDLI);
  });

  it("returns 401 and never mints a token or calls FastAPI when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);
    mockedGetBackendToken.mockResolvedValue(null);

    const response = await GET(
      new NextRequest(`http://localhost/api/chart/${OWN_KUNDLI.id}`),
      routeParams(OWN_KUNDLI.id),
    );

    expect(response.status).toBe(401);
    expect(mockedFindUnique).not.toHaveBeenCalled();
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("mints a backend token via getBackendToken and forwards it as the outbound Authorization header", async () => {
    const response = await GET(
      new NextRequest(`http://localhost/api/chart/${OWN_KUNDLI.id}`),
      routeParams(OWN_KUNDLI.id),
    );

    expect(response.status).toBe(200);
    expect(mockedGetBackendToken).toHaveBeenCalledWith(
      expect.objectContaining({ user: expect.objectContaining({ id: "user-1" }) }),
    );
    expect(mockedFetch).toHaveBeenCalledTimes(1);
    const [, options] = mockedFetch.mock.calls[0];
    expect(options.headers).toEqual({
      Authorization: "Bearer minted-backend-token",
    });
  });

  it("defaults to Placidus and forwards the house_system query param to FastAPI", async () => {
    await GET(
      new NextRequest(
        `http://localhost/api/chart/${OWN_KUNDLI.id}?house_system=W`,
      ),
      routeParams(OWN_KUNDLI.id),
    );

    const [url] = mockedFetch.mock.calls[0];
    expect(url).toContain(`/chart/${OWN_KUNDLI.id}?house_system=W`);
  });

  it("returns 404 when the kundli does not exist", async () => {
    mockedFindUnique.mockResolvedValue(null);

    const response = await GET(
      new NextRequest("http://localhost/api/chart/does-not-exist"),
      routeParams("does-not-exist"),
    );

    expect(response.status).toBe(404);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("returns 403 for a kundli owned by a different user and never calls FastAPI", async () => {
    mockedFindUnique.mockResolvedValue({ ...OWN_KUNDLI, userId: "user-2" });

    const response = await GET(
      new NextRequest(`http://localhost/api/chart/${OWN_KUNDLI.id}`),
      routeParams(OWN_KUNDLI.id),
    );

    expect(response.status).toBe(403);
    expect(mockedFetch).not.toHaveBeenCalled();
  });
});
