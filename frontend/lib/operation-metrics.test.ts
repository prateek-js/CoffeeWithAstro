jest.mock("@vercel/functions", () => ({ metric: jest.fn() }));

import { metric } from "@vercel/functions";
import { measureServerOperation } from "./operation-metrics";

const mockedMetric = metric as jest.Mock;

describe("measureServerOperation", () => {
  beforeEach(() => mockedMetric.mockClear());

  it("emits bounded success outcome and duration samples without personal data", async () => {
    const response = await measureServerOperation("research.browse", "list", async () => new Response(null, { status: 200 }));
    expect(response.status).toBe(200);
    expect(mockedMetric).toHaveBeenCalledWith("research.browse.requests", 1, { operation: "list", outcome: "success" });
    expect(mockedMetric).toHaveBeenCalledWith("research.browse.duration_ms", expect.any(Number), { operation: "list", outcome: "success" });
    expect(JSON.stringify(mockedMetric.mock.calls)).not.toMatch(/user|kundli|chartId/i);
  });

  it("records non-2xx responses as errors without replacing the response", async () => {
    const response = await measureServerOperation("research.publication", "publish", async () => new Response(null, { status: 403 }));
    expect(response.status).toBe(403);
    expect(mockedMetric).toHaveBeenCalledWith("research.publication.requests", 1, { operation: "publish", outcome: "error" });
  });

  it("records a thrown failure as an error and rethrows it", async () => {
    const failure = new Error("database offline");
    await expect(measureServerOperation("research.admin", "unpublish", async () => { throw failure; })).rejects.toBe(failure);
    expect(mockedMetric).toHaveBeenCalledWith("research.admin.requests", 1, { operation: "unpublish", outcome: "error" });
    expect(mockedMetric).toHaveBeenCalledWith("research.admin.duration_ms", expect.any(Number), { operation: "unpublish", outcome: "error" });
  });
});
