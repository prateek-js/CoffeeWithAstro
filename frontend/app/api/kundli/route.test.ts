/**
 * Unit tests for the kundli collection route handlers.
 *
 * `@/auth`, `@/lib/prisma`, and `@/lib/api` are mocked so these tests
 * exercise only the route handler's own logic (auth gate, validation,
 * scoping the query to the session's user id, geocode failure handling) —
 * not real database or network calls.
 */
import { NextRequest } from "next/server";

jest.mock("@/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    kundli: {
      findMany: jest.fn(),
      create: jest.fn(),
    },
  },
}));

jest.mock("@/lib/api", () => ({
  geocodePlace: jest.fn(),
}));

import { auth } from "@/auth";
import { geocodePlace } from "@/lib/api";
import { prisma } from "@/lib/prisma";

import { GET, POST } from "./route";

// `auth` is an overloaded function (no-arg session lookup vs. middleware
// wrapper usage); casting through `jest.MockedFunction<typeof auth>` picks
// up the wrong overload's parameter/return types, so mock it loosely here
// and rely on the test bodies for type safety.
const mockedAuth = auth as unknown as jest.Mock;
const mockedFindMany = prisma.kundli.findMany as jest.Mock;
const mockedCreate = prisma.kundli.create as jest.Mock;
const mockedGeocode = geocodePlace as jest.Mock;

function fakeSession(userId: string) {
  return {
    user: { id: userId, role: "USER" },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

function buildPostRequest(body: unknown) {
  return new NextRequest("http://localhost/api/kundli", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

describe("GET /api/kundli", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 401 when there is no authenticated session", async () => {
    mockedAuth.mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(mockedFindMany).not.toHaveBeenCalled();
  });

  it("scopes the query to the authenticated user's id only", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedFindMany.mockResolvedValue([{ id: "k1", userId: "user-1" }]);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "user-1" } }),
    );
    expect(body).toEqual([{ id: "k1", userId: "user-1" }]);
  });
});

describe("POST /api/kundli", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 401 when there is no authenticated session", async () => {
    mockedAuth.mockResolvedValue(null);

    const response = await POST(buildPostRequest({}));

    expect(response.status).toBe(401);
    expect(mockedCreate).not.toHaveBeenCalled();
  });

  it("returns 422 and does not create a record for an invalid payload", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));

    const response = await POST(
      buildPostRequest({
        name: "",
        dateOfBirth: "",
        timeOfBirth: "not-a-time",
        placeOfBirth: "x",
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(422);
    expect(body.error).toBe("validation_error");
    expect(Object.keys(body.fields)).toEqual(
      expect.arrayContaining([
        "name",
        "dateOfBirth",
        "timeOfBirth",
        "placeOfBirth",
      ]),
    );
    expect(mockedCreate).not.toHaveBeenCalled();
  });

  it("creates a kundli owned by the authenticated user and stores geocoded coordinates", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedGeocode.mockResolvedValue({
      lat: 12.9,
      lng: 77.6,
      displayName: "Bengaluru, India",
    });
    mockedCreate.mockResolvedValue({
      id: "k1",
      userId: "user-1",
      name: "Alice",
      latitude: 12.9,
      longitude: 77.6,
    });

    const response = await POST(
      buildPostRequest({
        name: "Alice",
        dateOfBirth: "1990-01-01",
        timeOfBirth: "10:30",
        placeOfBirth: "Bengaluru",
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(mockedGeocode).toHaveBeenCalledWith("Bengaluru");
    expect(mockedCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "user-1",
          latitude: 12.9,
          longitude: 77.6,
        }),
      }),
    );
    expect(body.userId).toBe("user-1");
  });

  it("still creates the kundli with null coordinates when geocoding fails", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedGeocode.mockResolvedValue(null);
    mockedCreate.mockResolvedValue({ id: "k2", userId: "user-1" });

    const response = await POST(
      buildPostRequest({
        name: "Bob",
        dateOfBirth: "1990-01-01",
        timeOfBirth: "10:30",
        placeOfBirth: "Nowhereville",
      }),
    );

    expect(response.status).toBe(201);
    expect(mockedCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ latitude: null, longitude: null }),
      }),
    );
  });
});
