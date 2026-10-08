/**
 * Unit tests for the transit-snapshot proxy route: auth (401 before any
 * lookup or upstream call), ownership (404/403, admin bypass), parameter
 * validation, and byte-for-byte passthrough of the upstream body.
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

function fakeSession(userId: string, role = "USER") {
  return {
    user: { id: userId, role },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

function routeParams(id: string) {
  return { params: Promise.resolve({ id }) };
}

function snapshotRequest(id: string, query = "timestamp=1711972800") {
  return new NextRequest(`http://localhost/api/transit-snapshot/${id}?${query}`);
}

const OWN_KUNDLI = { id: "kundli-1", userId: "user-1" };

describe("GET /api/transit-snapshot/[id]", () => {
  let mockedFetch: jest.Mock;
  const upstreamBytes = new Uint8Array([1, 2, 3, 250]).buffer;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      headers: new Headers({ "content-type": "application/octet-stream" }),
      arrayBuffer: async () => upstreamBytes,
    });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
    mockedFindUnique.mockResolvedValue(OWN_KUNDLI);
  });

  it("returns 401 without a lookup or upstream call when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);
    mockedGetBackendToken.mockResolvedValue(null);

    const response = await GET(snapshotRequest(OWN_KUNDLI.id), routeParams(OWN_KUNDLI.id));

    expect(response.status).toBe(401);
    expect(mockedFindUnique).not.toHaveBeenCalled();
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("returns 404 for an unknown kundli and never calls FastAPI", async () => {
    mockedFindUnique.mockResolvedValue(null);
    const response = await GET(snapshotRequest("nope"), routeParams("nope"));
    expect(response.status).toBe(404);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("returns 403 for a kundli owned by another user", async () => {
    mockedFindUnique.mockResolvedValue({ id: "kundli-2", userId: "someone-else" });
    const response = await GET(snapshotRequest("kundli-2"), routeParams("kundli-2"));
    expect(response.status).toBe(403);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("lets an admin read another user's kundli", async () => {
    mockedAuth.mockResolvedValue(fakeSession("admin-1", "ADMIN"));
    mockedFindUnique.mockResolvedValue({ id: "kundli-2", userId: "someone-else" });
    const response = await GET(snapshotRequest("kundli-2"), routeParams("kundli-2"));
    expect(response.status).toBe(200);
  });

  it.each(["", "timestamp=abc", "timestamp=-5", "timestamp=1.5"])(
    "rejects a missing or malformed timestamp (%s) with 400",
    async (query) => {
      const response = await GET(snapshotRequest(OWN_KUNDLI.id, query), routeParams(OWN_KUNDLI.id));
      expect(response.status).toBe(400);
      expect(mockedFetch).not.toHaveBeenCalled();
    },
  );

  it("forwards the timestamp, house system and bearer token to FastAPI", async () => {
    await GET(
      snapshotRequest(OWN_KUNDLI.id, "timestamp=1711972800&house_system=W"),
      routeParams(OWN_KUNDLI.id),
    );

    const [url, options] = mockedFetch.mock.calls[0];
    expect(url).toContain(
      `/transit-snapshot/${OWN_KUNDLI.id}?timestamp=1711972800&house_system=W`,
    );
    expect(options.headers).toEqual({ Authorization: "Bearer minted-backend-token" });
  });

  it("defaults to Placidus for an unrecognised house system", async () => {
    await GET(
      snapshotRequest(OWN_KUNDLI.id, "timestamp=1711972800&house_system=X"),
      routeParams(OWN_KUNDLI.id),
    );
    expect(mockedFetch.mock.calls[0][0]).toContain("house_system=P");
  });

  it("passes the upstream body and status through byte-for-byte", async () => {
    mockedFetch.mockResolvedValue({
      status: 422,
      headers: new Headers({ "content-type": "application/json" }),
      arrayBuffer: async () => upstreamBytes,
    });
    const response = await GET(snapshotRequest(OWN_KUNDLI.id), routeParams(OWN_KUNDLI.id));
    expect(response.status).toBe(422);
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array(upstreamBytes));
  });

  it("returns 502 when FastAPI is unreachable", async () => {
    mockedFetch.mockRejectedValue(new Error("down"));
    const response = await GET(snapshotRequest(OWN_KUNDLI.id), routeParams(OWN_KUNDLI.id));
    expect(response.status).toBe(502);
  });
});
