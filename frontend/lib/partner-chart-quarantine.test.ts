import { NextRequest } from "next/server";

jest.mock("@/auth", () => ({ auth: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    kundli: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  },
}));
jest.mock("@/lib/api", () => ({ geocodePlace: jest.fn() }));

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { GET as listKundlis } from "@/app/api/kundli/route";
import { DELETE, GET, PATCH } from "@/app/api/kundli/[id]/route";

const mockedAuth = auth as unknown as jest.Mock;
const kundli = prisma.kundli as unknown as {
  findMany: jest.Mock;
  findUnique: jest.Mock;
  update: jest.Mock;
  delete: jest.Mock;
};
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const NON_READY = ["PROCESSING", "FAILED_PERMANENT", "FAILED_RETRYABLE"] as const;

function session(role = "USER", userId = "integration-owner") {
  return {
    user: { id: userId, role },
    expires: "2026-12-30T00:00:00.000Z",
  } as never;
}

function request(id: string, method = "GET", body?: unknown) {
  return new NextRequest(`http://localhost/api/kundli/${id}`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockedAuth.mockResolvedValue(session());
  kundli.findMany.mockResolvedValue([]);
});

test.each(NON_READY)("collection query excludes %s partner charts", async (status) => {
  await listKundlis(new NextRequest("http://localhost/api/kundli"));
  const where = kundli.findMany.mock.calls[0][0].where;
  expect(where.userId).toBe("integration-owner");
  expect(
    kundli.findMany.mock.calls[0][0].where.OR.some(
      (clause: { partnerChart?: { status?: string } | null }) =>
        clause.partnerChart !== null && clause.partnerChart?.status === "READY",
    ),
  ).toBe(true);
  expect(status).toMatch(/PROCESSING|FAILED/);
});

test.each(NON_READY)("GET hides an own %s chart by internal ID", async (status) => {
  kundli.findUnique.mockResolvedValue({
    id: `internal-${status}`,
    userId: "integration-owner",
    partnerChart: { status },
  });
  const response = await GET(request(`internal-${status}`), params(`internal-${status}`));
  expect(response.status).toBe(404);
});

test.each(NON_READY)("PATCH cannot mutate an own %s chart", async (status) => {
  kundli.findUnique.mockResolvedValue({
    id: `internal-${status}`,
    userId: "integration-owner",
    partnerChart: { status },
  });
  const response = await PATCH(
    request(`internal-${status}`, "PATCH", { name: "unauthorized edit" }),
    params(`internal-${status}`),
  );
  expect(response.status).toBe(404);
  expect(kundli.update).not.toHaveBeenCalled();
});

test.each(NON_READY)("DELETE cannot bypass owner-scoped ingestion deletion for %s", async (status) => {
  kundli.findUnique.mockResolvedValue({
    id: `internal-${status}`,
    userId: "integration-owner",
    partnerChart: { status },
  });
  const response = await DELETE(
    request(`internal-${status}`, "DELETE"),
    params(`internal-${status}`),
  );
  expect(response.status).toBe(404);
  expect(kundli.delete).not.toHaveBeenCalled();
});

test("admin and unusual internal IDs cannot bypass non-ready quarantine", async () => {
  mockedAuth.mockResolvedValue(session("ADMIN", "different-admin"));
  kundli.findUnique.mockResolvedValue({
    id: "legacy/random-looking internal-id",
    userId: "integration-owner",
    partnerChart: { status: "PROCESSING" },
  });
  const response = await GET(
    request("legacy%2Frandom-looking%20internal-id"),
    params("legacy/random-looking internal-id"),
  );
  expect(response.status).toBe(404);
});

test("READY partner charts permit generic reads but never legacy mutation", async () => {
  const row = {
    id: "ready-internal",
    userId: "integration-owner",
    name: "safe subject",
    dateOfBirth: new Date("1990-01-01T00:00:00.000Z"),
    timeOfBirth: "12:00",
    placeOfBirth: "Test place",
    latitude: 1,
    longitude: 2,
    partnerChart: { status: "READY" },
  };
  kundli.findUnique.mockResolvedValue(row);
  const read = await GET(request(row.id), params(row.id));
  expect(read.status).toBe(200);
  expect((await read.json()).partnerChart).toBeUndefined();
  const update = await PATCH(request(row.id, "PATCH", { name: "edit" }), params(row.id));
  const deletion = await DELETE(request(row.id, "DELETE"), params(row.id));
  expect(update.status).toBe(404);
  expect(deletion.status).toBe(404);
  expect(kundli.update).not.toHaveBeenCalled();
  expect(kundli.delete).not.toHaveBeenCalled();
});

test("personal charts retain legacy read, edit, and delete behavior", async () => {
  const row = {
    id: "personal-kundli",
    userId: "integration-owner",
    name: "Personal",
    dateOfBirth: new Date("1990-01-01T00:00:00.000Z"),
    timeOfBirth: "12:00",
    placeOfBirth: "Test place",
    latitude: null,
    longitude: null,
    partnerChart: null,
  };
  kundli.findUnique.mockResolvedValue(row);
  kundli.update.mockResolvedValue({ ...row, name: "Updated", partnerChart: null });
  kundli.delete.mockResolvedValue(row);
  expect((await GET(request(row.id), params(row.id))).status).toBe(200);
  expect((await PATCH(request(row.id, "PATCH", { name: "Updated" }), params(row.id))).status).toBe(200);
  expect((await DELETE(request(row.id, "DELETE"), params(row.id))).status).toBe(204);
});
