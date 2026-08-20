/**
 * Unit tests for the evaluate proxy route. Mirrors
 * `app/api/chart/[id]/route.test.ts`'s conventions — including the
 * ownership 403/404 checks, since this route applies the same
 * Prisma-based ownership guard before ever calling FastAPI (see
 * route.ts's docstring for why that's in-scope for this new route).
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

import { POST } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetBackendToken = getBackendToken as jest.Mock;
const mockedFindUnique = prisma.kundli.findUnique as jest.Mock;

function fakeSession(userId: string) {
  return {
    user: { id: userId, role: "USER" },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

function postRequest(body: unknown) {
  return new NextRequest("http://localhost/api/evaluate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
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

describe("POST /api/evaluate", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({ Career: [] }),
    });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
    mockedFindUnique.mockResolvedValue(OWN_KUNDLI);
  });

  it("returns 401 and never mints a token or calls FastAPI when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);
    mockedGetBackendToken.mockResolvedValue(null);

    const response = await POST(postRequest({ kundli_id: OWN_KUNDLI.id }));

    expect(response.status).toBe(401);
    expect(mockedFindUnique).not.toHaveBeenCalled();
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("returns 400 when kundli_id is missing from the body", async () => {
    const response = await POST(postRequest({}));

    expect(response.status).toBe(400);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("mints a backend token via getBackendToken and forwards it as the outbound Authorization header", async () => {
    const response = await POST(postRequest({ kundli_id: OWN_KUNDLI.id, divisional_chart: "D9" }));

    expect(response.status).toBe(200);
    expect(mockedGetBackendToken).toHaveBeenCalledWith(
      expect.objectContaining({ user: expect.objectContaining({ id: "user-1" }) }),
    );
    expect(mockedFetch).toHaveBeenCalledTimes(1);
    const [url, options] = mockedFetch.mock.calls[0];
    expect(url).toContain("/evaluate");
    expect(options.headers).toEqual({
      Authorization: "Bearer minted-backend-token",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(options.body)).toEqual({
      kundli_id: OWN_KUNDLI.id,
      divisional_chart: "D9",
    });
  });

  it("returns 404 when the kundli does not exist", async () => {
    mockedFindUnique.mockResolvedValue(null);

    const response = await POST(postRequest({ kundli_id: "does-not-exist" }));

    expect(response.status).toBe(404);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("returns 403 for a kundli owned by a different user and never calls FastAPI", async () => {
    mockedFindUnique.mockResolvedValue({ ...OWN_KUNDLI, userId: "user-2" });

    const response = await POST(postRequest({ kundli_id: OWN_KUNDLI.id }));

    expect(response.status).toBe(403);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("returns 502 when FastAPI is unreachable", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));

    const response = await POST(postRequest({ kundli_id: OWN_KUNDLI.id }));

    expect(response.status).toBe(502);
  });
});
