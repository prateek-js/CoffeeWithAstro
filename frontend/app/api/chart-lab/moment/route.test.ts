import { NextRequest } from "next/server";

jest.mock("@/auth", () => ({ auth: jest.fn() }));
jest.mock("@/lib/backend-token", () => ({ getBackendToken: jest.fn() }));

import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";
import { POST } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedToken = getBackendToken as unknown as jest.Mock;
const valid = {
  date: "2024-07-01",
  time: "12:00:30",
  latitude: 51.5074,
  longitude: -0.1278,
  houseSystem: "W",
};

function request(body: string) {
  return new NextRequest("http://localhost/api/chart-lab/moment", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}

describe("POST /api/chart-lab/moment", () => {
  let fetchMock: jest.Mock;
  const bytes = new Uint8Array([1, 2, 3, 4]);

  beforeEach(() => {
    jest.clearAllMocks();
    mockedAuth.mockResolvedValue({ user: { id: "user-1", role: "USER" }, expires: "2099-01-01" });
    mockedToken.mockResolvedValue("backend-token");
    fetchMock = jest.fn().mockResolvedValue({
      status: 200,
      headers: new Headers({ "content-type": "application/octet-stream" }),
      arrayBuffer: async () => bytes.buffer,
    });
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it("rejects an unauthenticated caller without an outbound call", async () => {
    mockedToken.mockResolvedValue(null);
    const response = await POST(request(JSON.stringify(valid)));
    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON", async () => {
    const response = await POST(request("{"));
    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [{ ...valid, date: "2024-02-30" }],
    [{ ...valid, date: "1 July 2024" }],
    [{ ...valid, time: "24:00" }],
    [{ ...valid, time: "12:99" }],
    [{ ...valid, latitude: 91 }],
    [{ ...valid, latitude: "51.5" }],
    [{ ...valid, longitude: -181 }],
    [{ ...valid, houseSystem: "X" }],
  ])("rejects invalid input without an outbound call", async (body) => {
    const response = await POST(request(JSON.stringify(body)));
    expect(response.status).toBe(422);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("forwards snake_case fields and the backend bearer token, then preserves encrypted bytes", async () => {
    const response = await POST(request(JSON.stringify(valid)));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/octet-stream");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
    expect(fetchMock).toHaveBeenCalledWith("http://localhost:8000/chart/moment", expect.objectContaining({
      method: "POST",
      headers: {
        Authorization: "Bearer backend-token",
        "Content-Type": "application/json",
      },
    }));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      date: valid.date,
      time: valid.time,
      latitude: valid.latitude,
      longitude: valid.longitude,
      house_system: "W",
    });
  });

  it("passes through upstream validation errors unchanged", async () => {
    const errorBytes = new TextEncoder().encode('{"detail":"outside ephemeris"}');
    fetchMock.mockResolvedValue({
      status: 422,
      headers: new Headers({ "content-type": "application/json" }),
      arrayBuffer: async () => errorBytes.buffer,
    });
    const response = await POST(request(JSON.stringify(valid)));
    expect(response.status).toBe(422);
    expect(await response.text()).toBe('{"detail":"outside ephemeris"}');
  });

  it("maps an unreachable backend to 502", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    const response = await POST(request(JSON.stringify(valid)));
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "upstream_unreachable" });
  });
});
