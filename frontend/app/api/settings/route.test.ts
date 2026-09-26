/**
 * Unit tests for the public app-settings proxy route (TASK-030).
 */
jest.mock("@/lib/app-settings", () => ({
  getMaxFreeKundlis: jest.fn(),
}));

import { getMaxFreeKundlis } from "@/lib/app-settings";

import { GET } from "./route";

const mockedGetMaxFreeKundlis = getMaxFreeKundlis as jest.Mock;

describe("GET /api/settings", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns the current maxFreeKundlis value with no auth required", async () => {
    mockedGetMaxFreeKundlis.mockResolvedValue(5);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ maxFreeKundlis: 5 });
  });

  it("reflects an admin-updated value", async () => {
    mockedGetMaxFreeKundlis.mockResolvedValue(12);

    const response = await GET();
    const body = await response.json();

    expect(body.maxFreeKundlis).toBe(12);
  });
});
