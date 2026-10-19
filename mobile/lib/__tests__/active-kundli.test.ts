import { resolveActiveKundli } from "../active-kundli";
import type { Kundli } from "../api";

jest.mock("../api", () => ({ listKundlis: jest.fn() }));
jest.mock("../auth", () => ({ useAuth: () => ({ token: null }) }));

const k = (id: string, createdAt: string): Kundli => ({
  id,
  userId: "u",
  name: id,
  dateOfBirth: "1990-01-01",
  timeOfBirth: "10:00",
  placeOfBirth: "Delhi",
  latitude: null,
  longitude: null,
  createdAt,
  updatedAt: createdAt,
});

describe("resolveActiveKundli", () => {
  const list = [k("old", "2024-01-01T00:00:00Z"), k("new", "2026-01-01T00:00:00Z"), k("mid", "2025-01-01T00:00:00Z")];

  it("uses the stored id when that kundli still exists", () => {
    expect(resolveActiveKundli(list, "mid")?.id).toBe("mid");
  });

  it("falls back to the most recently created when the stored id is gone", () => {
    expect(resolveActiveKundli(list, "deleted")?.id).toBe("new");
  });

  it("falls back to the most recently created when nothing is stored", () => {
    expect(resolveActiveKundli(list, null)?.id).toBe("new");
  });

  it("is null with no kundlis", () => {
    expect(resolveActiveKundli([], "x")).toBeNull();
  });
});
