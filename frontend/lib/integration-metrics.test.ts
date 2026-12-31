jest.mock("@vercel/functions", () => ({ metric: jest.fn() }));

import { metric } from "@vercel/functions";

import { measureIntegrationManagement } from "./integration-metrics";

const mockedMetric = metric as unknown as jest.Mock;

beforeEach(() => {
  mockedMetric.mockReset();
});

describe("measureIntegrationManagement", () => {
  it("returns the lifecycle result and emits only bounded success metrics", async () => {
    const result = { id: "integration-1", temporaryPassword: "test-only-credential" };

    await expect(measureIntegrationManagement("provision", async () => result)).resolves.toBe(result);

    expect(mockedMetric).toHaveBeenCalledWith("admin.integration.management", 1, {
      action: "provision", outcome: "success",
    });
    expect(mockedMetric).toHaveBeenCalledWith("admin.integration.management.duration_ms", expect.any(Number), {
      action: "provision", outcome: "success",
    });
    expect(mockedMetric.mock.calls[1][1]).toBeGreaterThanOrEqual(0);
    expect(JSON.stringify(mockedMetric.mock.calls)).not.toContain("test-only-credential");
    expect(JSON.stringify(mockedMetric.mock.calls)).not.toContain("integration-1");
  });

  it.each([
    ["login_taken", "Integration login is already in use"],
    ["validation_error", "Integration login must be 3-64 lowercase login characters"],
    ["validation_error", "Integration display name must be 1-120 characters"],
    ["not_found", "Integration account not found"],
    ["not_found", "Integration grant not found"],
    ["internal_error", "Test-only provider details"],
    ["internal_error", "constructor"],
    ["internal_error", "__proto__"],
  ])("maps a known public error to %s without exposing its details", async (outcome, message) => {
    await expect(measureIntegrationManagement("reset_password", async () => {
      throw new Error(message);
    })).rejects.toThrow(message);

    expect(mockedMetric).toHaveBeenCalledWith("admin.integration.management", 1, {
      action: "reset_password", outcome,
    });
    expect(mockedMetric).toHaveBeenCalledWith("admin.integration.management.duration_ms", expect.any(Number), {
      action: "reset_password", outcome,
    });
    expect(JSON.stringify(mockedMetric.mock.calls)).not.toContain(message);
  });

  it("preserves a successful result when observability is unavailable", async () => {
    mockedMetric.mockImplementation(() => { throw new Error("Test-only metric failure"); });
    const result = { status: "ok" };

    await expect(measureIntegrationManagement("disable", async () => result)).resolves.toBe(result);
  });

  it("preserves the primary service error when observability also fails", async () => {
    mockedMetric.mockImplementation(() => { throw new Error("Test-only metric failure"); });

    await expect(measureIntegrationManagement("revoke_grant", async () => {
      throw new Error("Integration grant not found");
    })).rejects.toThrow("Integration grant not found");
  });
});
