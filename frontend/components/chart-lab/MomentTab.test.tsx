/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { RawChartData } from "@/types/chart";
import { MomentTab } from "./MomentTab";

jest.mock("next-auth/react", () => ({
  useSession: () => ({ status: "authenticated" }),
}));

jest.mock("@/lib/chart-crypto", () => ({ decryptChartPayload: jest.fn() }));
import { decryptChartPayload } from "@/lib/chart-crypto";

const mockedDecrypt = decryptChartPayload as jest.Mock;

function mockResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    arrayBuffer: async () => body instanceof Uint8Array
      ? body.buffer
      : new TextEncoder().encode(JSON.stringify(body)).buffer,
  } as Response;
}

const rawChart: RawChartData = {
  kundli_id: "moment",
  house_system: "P",
  birth_timezone: "Asia/Kolkata",
  planets: [
    {
      planet_id: 0, name: "Ascendant", longitude: 0, sign_index: 0, sign_name: "Aries",
      degree_in_sign: 0, nakshatra_index: 0, nakshatra_name: "Ashwini", pada: 1,
      retrograde: false, speed: 0,
    },
    {
      planet_id: 1, name: "Moon", longitude: 45, sign_index: 1, sign_name: "Taurus",
      degree_in_sign: 15, nakshatra_index: 3, nakshatra_name: "Rohini", pada: 2,
      retrograde: false, speed: 12,
    },
  ],
  house_cusps: { cusps: [], ascendant: 0, mc: 0, house_system: "P", fallback: false },
  divisional_charts: {},
  dashas: { dashas: [{ lord: "Moon", start_date: "2020-01-01", end_date: "2026-01-01" }] },
  kp_cusps: [],
  kp_planet_sublords: [],
  kp_significators: {},
  chalit: [
    { planet: "Ascendant", natal_house: 1, chalit_house: 1 },
    { planet: "Moon", natal_house: 2, chalit_house: 2 },
  ],
};

describe("MomentTab", () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedDecrypt.mockResolvedValue(rawChart);
    fetchMock = jest.fn().mockImplementation((url: unknown) => {
      if (String(url).startsWith("/api/places")) {
        return Promise.resolve(mockResponse([
          { label: "Mumbai, India", lat: 19.076, lng: 72.8777 },
        ]));
      }
      return Promise.resolve(mockResponse(new Uint8Array([1, 2, 3])));
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    Object.assign(navigator, { geolocation: undefined });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  async function selectMumbai() {
    fireEvent.change(screen.getByRole("combobox", { name: "Place of birth" }), {
      target: { value: "Mumbai" },
    });
    const option = await screen.findByRole("button", { name: "Mumbai, India" }, { timeout: 1500 });
    fireEvent.click(option);
  }

  it("requires a selected place, date and time before requesting a chart", () => {
    render(<MomentTab profile="ASTROLOGER" />);
    expect(screen.queryByRole("button", { name: /^Save/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Get chart" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Choose a place suggestion");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId("chart-lab-result")).not.toBeInTheDocument();
  });

  it("validates a required field on blur and clears that error on focus", () => {
    render(<MomentTab profile="ASTROLOGER" />);
    const date = screen.getByLabelText("Moment date");
    fireEvent.blur(date);
    expect(screen.getByRole("alert")).toHaveTextContent("Moment date is required");
    fireEvent.focus(date);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("fills the current local date and time with Now, here", () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-12-16T14:05:00Z"));
    render(<MomentTab profile="GENERAL" />);
    fireEvent.click(screen.getByRole("button", { name: "Now, here" }));
    expect(screen.getByLabelText("Moment date")).toHaveValue("2026-12-16");
    expect(screen.getByLabelText("Moment time")).toHaveValue(
      new Date("2026-12-16T14:05:00Z").toTimeString().slice(0, 5),
    );
  });

  it("submits selected coordinates and renders the decrypted chart, dasha and read-only timezone", async () => {
    render(<MomentTab profile="ASTROLOGER" />);
    await selectMumbai();
    fireEvent.change(screen.getByLabelText("Moment date"), { target: { value: "2031-03-12" } });
    fireEvent.change(screen.getByLabelText("Moment time"), { target: { value: "06:30" } });
    fireEvent.click(screen.getByRole("button", { name: "Get chart" }));

    expect(await screen.findByTestId("chart-lab-result")).toBeInTheDocument();
    expect(screen.getByText("Time zone: Asia/Kolkata")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save moment chart" })).toBeInTheDocument();
    expect(screen.getByText(/Starting Mahadasha:/)).toHaveTextContent("Moon");
    expect(mockedDecrypt).toHaveBeenCalledWith(expect.any(ArrayBuffer), "moment");
    const momentCall = fetchMock.mock.calls.find(([url]) => url === "/api/chart-lab/moment");
    expect(JSON.parse(momentCall[1].body)).toEqual({
      date: "2031-03-12",
      time: "06:30",
      latitude: 19.076,
      longitude: 72.8777,
      houseSystem: "P",
    });
  });

  it("shows the backend's range message without retaining a result", async () => {
    fetchMock.mockImplementation((url: unknown) => {
      if (String(url).startsWith("/api/places")) {
        return Promise.resolve(mockResponse([
          { label: "Mumbai, India", lat: 19.076, lng: 72.8777 },
        ]));
      }
      return Promise.resolve(mockResponse({ detail: "outside ephemeris range" }, 422));
    });
    render(<MomentTab profile="GENERAL" />);
    await selectMumbai();
    fireEvent.change(screen.getByLabelText("Moment date"), { target: { value: "9999-01-01" } });
    fireEvent.change(screen.getByLabelText("Moment time"), { target: { value: "06:30" } });
    fireEvent.click(screen.getByRole("button", { name: "Get chart" }));

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("outside ephemeris range"));
    expect(screen.queryByTestId("chart-lab-result")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Save/ })).not.toBeInTheDocument();
  });
});
