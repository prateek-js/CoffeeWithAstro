/**
 * Unit tests for the kundli item route handlers, focused on ownership
 * enforcement: a signed-in user must not be able to read, update, or delete
 * a kundli that belongs to a different user.
 */
import { NextRequest } from "next/server";

jest.mock("@/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    kundli: {
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  },
}));

jest.mock("@/lib/api", () => ({
  geocodePlace: jest.fn(),
}));

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

import { DELETE, GET, PATCH } from "./route";

// `auth` is an overloaded function (no-arg session lookup vs. middleware
// wrapper usage); casting through `jest.MockedFunction<typeof auth>` picks
// up the wrong overload's parameter/return types, so mock it loosely here
// and rely on the test bodies for type safety.
const mockedAuth = auth as unknown as jest.Mock;
const mockedFindUnique = prisma.kundli.findUnique as jest.Mock;
const mockedUpdate = prisma.kundli.update as jest.Mock;
const mockedDelete = prisma.kundli.delete as jest.Mock;

function fakeSession(userId: string) {
  return {
    user: { id: userId, role: "USER" },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

function routeParams(id: string) {
  return { params: Promise.resolve({ id }) };
}

const OTHER_USERS_KUNDLI = {
  id: "kundli-owned-by-user-2",
  userId: "user-2",
  name: "Someone Else",
  dateOfBirth: new Date("1985-05-05"),
  timeOfBirth: "08:00",
  placeOfBirth: "Mumbai",
  latitude: null,
  longitude: null,
};

describe("GET/PATCH/DELETE /api/kundli/[id] ownership enforcement", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedFindUnique.mockResolvedValue(OTHER_USERS_KUNDLI);
  });

  it("GET returns 403 for a kundli owned by a different user", async () => {
    const response = await GET(
      new NextRequest(
        "http://localhost/api/kundli/kundli-owned-by-user-2",
      ),
      routeParams(OTHER_USERS_KUNDLI.id),
    );

    expect(response.status).toBe(403);
  });

  it("GET returns 404 when the kundli does not exist at all", async () => {
    mockedFindUnique.mockResolvedValue(null);

    const response = await GET(
      new NextRequest("http://localhost/api/kundli/does-not-exist"),
      routeParams("does-not-exist"),
    );

    expect(response.status).toBe(404);
  });

  it("GET returns 200 when the kundli belongs to the requesting user", async () => {
    mockedFindUnique.mockResolvedValue({
      ...OTHER_USERS_KUNDLI,
      id: "kundli-owned-by-user-1",
      userId: "user-1",
    });

    const response = await GET(
      new NextRequest(
        "http://localhost/api/kundli/kundli-owned-by-user-1",
      ),
      routeParams("kundli-owned-by-user-1"),
    );

    expect(response.status).toBe(200);
  });

  it("PATCH updates and returns 200 when the kundli belongs to the requesting user", async () => {
    const ownKundli = {
      ...OTHER_USERS_KUNDLI,
      id: "kundli-owned-by-user-1",
      userId: "user-1",
    };
    mockedFindUnique.mockResolvedValue(ownKundli);
    mockedUpdate.mockResolvedValue({ ...ownKundli, name: "Updated Name" });

    const request = new NextRequest(
      "http://localhost/api/kundli/kundli-owned-by-user-1",
      {
        method: "PATCH",
        body: JSON.stringify({ name: "Updated Name" }),
        headers: { "Content-Type": "application/json" },
      },
    );

    const response = await PATCH(request, routeParams(ownKundli.id));
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(mockedUpdate).toHaveBeenCalledWith({
      where: { id: ownKundli.id },
      data: { name: "Updated Name" },
    });
    expect(json.name).toBe("Updated Name");
  });

  it("PATCH returns 403 for a kundli owned by a different user and does not write to it", async () => {
    const request = new NextRequest(
      "http://localhost/api/kundli/kundli-owned-by-user-2",
      {
        method: "PATCH",
        body: JSON.stringify({ name: "Hijacked" }),
        headers: { "Content-Type": "application/json" },
      },
    );

    const response = await PATCH(request, routeParams(OTHER_USERS_KUNDLI.id));

    expect(response.status).toBe(403);
    expect(mockedUpdate).not.toHaveBeenCalled();
  });

  it("DELETE returns 403 for a kundli owned by a different user and does not delete it", async () => {
    const response = await DELETE(
      new NextRequest(
        "http://localhost/api/kundli/kundli-owned-by-user-2",
        { method: "DELETE" },
      ),
      routeParams(OTHER_USERS_KUNDLI.id),
    );

    expect(response.status).toBe(403);
    expect(mockedDelete).not.toHaveBeenCalled();
  });

  it("DELETE deletes and returns 204 when the kundli belongs to the requesting user", async () => {
    const ownKundli = {
      ...OTHER_USERS_KUNDLI,
      id: "kundli-owned-by-user-1",
      userId: "user-1",
    };
    mockedFindUnique.mockResolvedValue(ownKundli);
    mockedDelete.mockResolvedValue(ownKundli);

    const response = await DELETE(
      new NextRequest(
        "http://localhost/api/kundli/kundli-owned-by-user-1",
        { method: "DELETE" },
      ),
      routeParams(ownKundli.id),
    );

    expect(response.status).toBe(204);
    expect(mockedDelete).toHaveBeenCalledWith({ where: { id: ownKundli.id } });
  });

  it("returns 401 (before any database access) when there is no authenticated session", async () => {
    mockedAuth.mockResolvedValue(null);

    const response = await GET(
      new NextRequest("http://localhost/api/kundli/some-id"),
      routeParams("some-id"),
    );

    expect(response.status).toBe(401);
    expect(mockedFindUnique).not.toHaveBeenCalled();
  });
});
