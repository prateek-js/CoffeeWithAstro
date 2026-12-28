/** @jest-environment jsdom */

import "@testing-library/jest-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import type { SkyOverheadResponse } from "@/lib/local-sky-contract";
import { LocalCosmicSky } from "@/components/home/LocalCosmicSky";
import { useOverheadSky } from "@/hooks/useOverheadSky";
import { formatSkyLocalTime } from "@/lib/local-sky-present";

jest.mock("@/hooks/useOverheadSky", () => ({ useOverheadSky: jest.fn() }));

interface CommitFrame {
  place: string;
  payloadAsOf: string | null;
  requestedAsOf: string | null;
  isUpdating: boolean;
  error: string | null;
  text: string;
}

const mockCommit = jest.fn<void, [CommitFrame]>();

// This layout-effect witness records the actual committed card props and DOM
// text before any useOverheadSky passive reset can hide a bad transition.
jest.mock("@/components/home/SkyOverheadCard", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const actual = jest.requireActual<typeof import("@/components/home/SkyOverheadCard")>(
    "@/components/home/SkyOverheadCard",
  );
  function CommitWitness(props: ComponentProps<typeof actual.SkyOverheadCard>) {
    const rootRef = React.useRef<HTMLDivElement>(null);
    React.useLayoutEffect(() => {
      mockCommit({
        place: props.place.label,
        payloadAsOf: props.payload?.asOf ?? null,
        requestedAsOf: props.requestedAsOf,
        isUpdating: props.isUpdating,
        error: props.error,
        text: rootRef.current?.textContent ?? "",
      });
    });
    return React.createElement(
      "div",
      { ref: rootRef },
      React.createElement(actual.SkyOverheadCard, props),
    );
  }
  return { SkyOverheadCard: CommitWitness };
});

const mockUseOverheadSky = useOverheadSky as jest.MockedFunction<typeof useOverheadSky>;

function payload(asOf = "2026-12-28T17:00:00.000Z"): SkyOverheadResponse {
  const names = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
  return {
    asOf,
    timeZoneName: "Asia/Kolkata",
    timeDisplayBasis: "selected-place",
    altitudeModel: "geometric-sea-level",
    bodies: names.map((body, index) => ({
      body: body as SkyOverheadResponse["bodies"][number]["body"],
      trueAltitudeDeg: 10 + index,
      azimuthDeg: 30 + index,
      aboveHorizon: true,
    })) as SkyOverheadResponse["bodies"],
  };
}

function successfulSearch() {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({
      candidates: [
        {
          label: "Bengaluru, Karnataka, India",
          lat: 12.9715987,
          lng: 77.5945667,
          placeKind: "locality",
        },
      ],
    }),
  }) as unknown as typeof fetch;
}

describe("LocalCosmicSky", () => {
  beforeEach(() => {
    mockUseOverheadSky.mockReset();
    mockUseOverheadSky.mockReturnValue({ payload: null, isUpdating: false, error: null, requestedAsOf: null });
    mockCommit.mockClear();
    Object.defineProperty(globalThis, "IntersectionObserver", {
      configurable: true,
      value: undefined,
    });
  });

  it("starts with an actionable empty state and distinguishes global geocentric facts", () => {
    render(<LocalCosmicSky date={new Date("2026-12-28T17:00:00Z")} isLive />);
    expect(screen.getByRole("heading", { name: "The sky over your chosen place" })).toBeInTheDocument();
    expect(screen.getByText(/global rashi and nakshatra positions do not change with place/i)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "City, state or country" })).toBeInTheDocument();
    expect(screen.queryAllByTestId("overhead-body-row")).toHaveLength(0);
    expect(mockUseOverheadSky.mock.calls[0][0].place).toBeNull();
  });

  it("keeps selected full coordinates for the hook and presents the seven-body result", async () => {
    successfulSearch();
    mockUseOverheadSky.mockReturnValue({ payload: payload(), isUpdating: false, error: null, requestedAsOf: null });
    render(<LocalCosmicSky date={new Date("2026-12-28T17:00:00Z")} isLive={false} />);
    fireEvent.change(screen.getByRole("textbox", { name: "City, state or country" }), {
      target: { value: "Bengaluru" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Find places" }));
    const choice = await screen.findByRole("button", { name: "Use Bengaluru, Karnataka, India" });
    await act(async () => fireEvent.click(choice));

    expect(mockUseOverheadSky.mock.calls.at(-1)?.[0].place).toEqual({
      label: "Bengaluru, Karnataka, India",
      lat: 12.9715987,
      lng: 77.5945667,
      placeKind: "locality",
    });
    expect(mockUseOverheadSky.mock.calls.at(-1)?.[0].isLive).toBe(false);
    expect(screen.getByRole("heading", { name: "Sky at Bengaluru, Karnataka, India" })).toBeInTheDocument();
    expect(screen.getAllByTestId("overhead-body-row")).toHaveLength(7);
  });

  it("passes through update and error states without touching the global sky", () => {
    mockUseOverheadSky.mockReturnValue({
      payload: null,
      isUpdating: false,
      error: "The local sky is temporarily unavailable. Try again.",
      requestedAsOf: null,
    });
    const date = new Date("2026-12-28T17:00:00Z");
    const { rerender } = render(<LocalCosmicSky date={date} isLive />);
    // No selected place means no local result card; global explanation remains.
    expect(screen.getByText(/global rashi and nakshatra positions do not change with place/i)).toBeInTheDocument();
    expect(screen.queryAllByTestId("overhead-body-row")).toHaveLength(0);
    rerender(<LocalCosmicSky date={date} isLive={false} />);
    expect(mockUseOverheadSky.mock.calls.at(-1)?.[0].asOf).toBe(date);
  });

  it("offers a retry token after an error once a place is selected", async () => {
    successfulSearch();
    mockUseOverheadSky.mockReturnValue({ payload: null, isUpdating: false, error: "Try again.", requestedAsOf: null });
    render(<LocalCosmicSky date={new Date("2026-12-28T17:00:00Z")} isLive={false} />);
    fireEvent.change(screen.getByRole("textbox", { name: "City, state or country" }), {
      target: { value: "Bengaluru" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Find places" }));
    fireEvent.click(await screen.findByRole("button", { name: "Use Bengaluru, Karnataka, India" }));
    const before = mockUseOverheadSky.mock.calls.at(-1)?.[0].retryToken;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    const after = mockUseOverheadSky.mock.calls.at(-1)?.[0].retryToken;
    expect(after).toBe((before ?? 0) + 1);
  });

  describe("real hook committed transitions", () => {
    const PLACE_A = { label: "Place A", lat: 10.1234567, lng: 20.1234567, placeKind: "locality" } as const;
    const PLACE_B = { label: "Place B", lat: -30.1234567, lng: -40.1234567, placeKind: "locality" } as const;
    const T0 = "2026-12-28T17:00:00.000Z";
    const T1 = "2026-12-28T17:00:01.000Z";

    function jsonResponse(body: unknown, status = 200): Response {
      return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
    }

    function installFetch(overheadAResponse: Response) {
      const pendingB = new Promise<Response>(() => undefined);
      global.fetch = jest.fn(async (url: string, options: RequestInit) => {
        const body = JSON.parse(String(options.body)) as { query?: string; latitude?: number };
        if (url === "/api/sky/places/search") {
          const place = body.query === PLACE_B.label ? PLACE_B : PLACE_A;
          return jsonResponse({ candidates: [place] });
        }
        return body.latitude === PLACE_A.lat ? overheadAResponse : pendingB;
      }) as unknown as typeof fetch;
    }

    async function choosePlace(query: string) {
      const field = screen.getByRole("textbox", { name: "City, state or country" });
      fireEvent.change(field, { target: { value: query } });
      fireEvent.click(screen.getByRole("button", { name: "Find places" }));
      const choice = await screen.findByRole("button", { name: `Use ${query}` });
      fireEvent.click(choice);
    }

    function committedPlace(place: string): CommitFrame | undefined {
      return mockCommit.mock.calls.map(([frame]) => frame).find((frame) => frame.place === place);
    }

    beforeEach(() => {
      const actual = jest.requireActual<typeof import("@/hooks/useOverheadSky")>(
        "@/hooks/useOverheadSky",
      );
      mockUseOverheadSky.mockImplementation(actual.useOverheadSky);
    });

    it("never commits completed A rows under newly selected B before passive effects", async () => {
      installFetch(jsonResponse(payload(T0)));
      render(<LocalCosmicSky date={new Date(T0)} isLive={false} />);
      await choosePlace(PLACE_A.label);
      expect(await screen.findAllByTestId("overhead-body-row")).toHaveLength(7);
      expect(mockCommit.mock.calls.at(-1)?.[0].requestedAsOf).toBeNull();

      await choosePlace(PLACE_B.label);

      const firstB = committedPlace(PLACE_B.label);
      expect(firstB).toEqual(expect.objectContaining({ payloadAsOf: null, error: null, isUpdating: true, requestedAsOf: T0 }));
      expect(firstB?.text).not.toContain("+10.0° above horizon");
      expect(firstB?.text).toContain("Sky at Place B");
      expect(firstB?.text).toContain(`Target shared instant (UTC): ${T0}`);
    });

    it("never attaches A's failure to newly selected B before passive effects", async () => {
      installFetch(jsonResponse({ error: "overhead_calculation_failed" }, 500));
      render(<LocalCosmicSky date={new Date(T0)} isLive={false} />);
      await choosePlace(PLACE_A.label);
      expect(await screen.findByRole("alert")).toHaveTextContent(/temporarily unavailable/i);

      await choosePlace(PLACE_B.label);

      const firstB = committedPlace(PLACE_B.label);
      expect(firstB).toEqual(expect.objectContaining({ payloadAsOf: null, error: null, isUpdating: true }));
      expect(firstB?.text).not.toContain("The local sky is temporarily unavailable");
    });

    it("marks retained same-place rows updating in the first changed-asOf commit with their exact old timestamp", async () => {
      installFetch(jsonResponse(payload(T0)));
      const { rerender } = render(<LocalCosmicSky date={new Date(T0)} isLive={false} />);
      await choosePlace(PLACE_A.label);
      expect(await screen.findAllByTestId("overhead-body-row")).toHaveLength(7);
      const previousFrameCount = mockCommit.mock.calls.length;

      rerender(<LocalCosmicSky date={new Date(T1)} isLive={false} />);

      const transition = mockCommit.mock.calls[previousFrameCount]?.[0];
      expect(transition).toEqual(expect.objectContaining({ payloadAsOf: T0, isUpdating: true, requestedAsOf: T1 }));
      expect(transition?.text).toContain(formatSkyLocalTime(payload(T0)).text);
      expect(transition?.text).toContain(`Target shared instant (UTC): ${T1}`);
      expect(transition?.text).not.toContain(formatSkyLocalTime(payload(T1)).text);
    });
  });
});
