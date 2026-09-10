/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, waitFor } from "@testing-library/react";

import { CosmicAlertsBell, useTransitAlerts } from "./useTransitAlerts";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { emptyTransitSnapshot, type TransitSnapshot } from "@/lib/transit-events";
import type { RawChartPlanet } from "@/types/chart";

// The hook decrypts the chart response via `decryptChartPayload` (AES-GCM
// over WebCrypto). Tests exercise the plaintext diff/toast logic, not the
// wire encryption, so decryption is stubbed to a plain UTF-8 JSON decode of
// whatever bytes `makeFetchMock`'s chart branch below produces.
jest.mock("@/lib/chart-crypto", () => ({
  decryptChartPayload: jest.fn(async (buf: ArrayBuffer) =>
    JSON.parse(new TextDecoder().decode(new Uint8Array(buf))),
  ),
}));

function makePlanet(overrides: Partial<RawChartPlanet> = {}): RawChartPlanet {
  return {
    planet_id: 1,
    name: "Mars",
    longitude: 30.5,
    sign_index: 1,
    sign_name: "Taurus",
    degree_in_sign: 0.5,
    nakshatra_index: 0,
    nakshatra_name: "Krittika",
    pada: 2,
    retrograde: false,
    speed: 0.6,
    ...overrides,
  };
}

const OBSERVED = "2026-09-07";

// jest config maps @/ but real Date is needed for todayIsoDate() inside the
// hook — stub Date.now-free: the hook calls todayIsoDate() with no arg, so
// freeze Date globally to the OBSERVED date.
const FIXED_NOW = new Date(2026, 8, 7, 12, 0, 0);
const RealDate = Date;

function makeFetchMock(options: {
  kundlis?: Array<{ id: string; name?: string }> | { error: string };
  transitPlanets?: RawChartPlanet[] | null;
  chartStatus?: number;
  kundliStatus?: number;
}) {
  return jest.fn(async (url: string) => {
    if (url === "/api/kundli") {
      const status = options.kundliStatus ?? 200;
      const body = status === 200 ? (options.kundlis ?? []) : { error: "unauthorized" };
      return { ok: status === 200, status, json: async () => body } as Response;
    }
    if (url.startsWith("/api/chart/")) {
      const status = options.chartStatus ?? 200;
      const body =
        status === 200
          ? { kundli_id: "k1", transit_planets: options.transitPlanets ?? [] }
          : { error: "boom" };
      return {
        ok: status === 200,
        status,
        json: async () => body,
        arrayBuffer: async () => new TextEncoder().encode(JSON.stringify(body)).buffer,
      } as unknown as Response;
    }
    throw new Error(`unexpected fetch: ${url}`);
  });
}

describe("useTransitAlerts / CosmicAlertsBell", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: FIXED_NOW });
    window.localStorage.clear();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("first observation: stores the baseline snapshot, emits no toast, no badge", async () => {
    global.fetch = makeFetchMock({
      kundlis: [{ id: "k1" }],
      transitPlanets: [makePlanet({ name: "Mars", sign_index: 3 })],
    }) as unknown as typeof fetch;

    render(
      <ToastProvider>
        <CosmicAlertsBell />
      </ToastProvider>,
    );

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    // Wait for the state flush.
    await actFlush();

    expect(screen.queryByTestId("unread-badge")).not.toBeInTheDocument();
    expect(screen.queryByText("Cosmic alert")).not.toBeInTheDocument();

    const stored = JSON.parse(
      window.localStorage.getItem("coffeewithastro:alerts:snapshot")!,
    ) as TransitSnapshot;
    expect(stored.signIndices).toEqual({ Mars: 3 });
    expect(stored.observedOn).toBe(OBSERVED);
  });

  it("second visit with a changed sign: toasts once, badges, persists events", async () => {
    // Seed the previous snapshot + empty toasted set.
    const previous = emptyTransitSnapshot("2026-09-06");
    previous.signIndices = { Mars: 1 };
    previous.retrograde = { Mars: false };
    window.localStorage.setItem("coffeewithastro:alerts:snapshot", JSON.stringify(previous));
    window.localStorage.setItem("coffeewithastro:alerts:toasted", "[]");
    window.localStorage.setItem("coffeewithastro:alerts:read", "[]");

    global.fetch = makeFetchMock({
      kundlis: [{ id: "k1" }],
      transitPlanets: [makePlanet({ name: "Mars", sign_index: 2, sign_name: "Gemini" })],
    }) as unknown as typeof fetch;

    render(
      <ToastProvider>
        <CosmicAlertsBell />
      </ToastProvider>,
    );

    await actFlush();

    expect(await screen.findByText("Cosmic alert")).toBeInTheDocument();
    expect(await screen.findByText("Mars enters Gemini")).toBeInTheDocument();
    expect(screen.getByTestId("unread-badge")).toHaveTextContent("1");

    // Events + snapshot persisted; toasted guard set.
    const events = JSON.parse(window.localStorage.getItem("coffeewithastro:alerts:events")!);
    expect(events).toHaveLength(1);
    expect(events[0].id).toBe("ingress:Mars");
    expect(JSON.parse(window.localStorage.getItem("coffeewithastro:alerts:toasted")!)).toEqual([
      "ingress:Mars",
    ]);
  });

  it("reload after toasting: event persists in inbox but is never re-toasted", async () => {
    // Simulate the previous session: event stored, marked toasted AND read.
    window.localStorage.setItem(
      "coffeewithastro:alerts:events",
      JSON.stringify([
        {
          id: "ingress:Mars",
          kind: "ingress",
          planet: "Mars",
          detail: "Mars enters Gemini",
          severity: "info",
          observedOn: OBSERVED,
        },
      ]),
    );
    window.localStorage.setItem("coffeewithastro:alerts:read", JSON.stringify(["ingress:Mars"]));
    window.localStorage.setItem(
      "coffeewithastro:alerts:toasted",
      JSON.stringify(["ingress:Mars"]),
    );
    const previous = emptyTransitSnapshot(OBSERVED);
    previous.signIndices = { Mars: 2 };
    previous.retrograde = { Mars: false };
    window.localStorage.setItem("coffeewithastro:alerts:snapshot", JSON.stringify(previous));

    // Same transit state as before — no new event.
    global.fetch = makeFetchMock({
      kundlis: [{ id: "k1" }],
      transitPlanets: [makePlanet({ name: "Mars", sign_index: 2, sign_name: "Gemini" })],
    }) as unknown as typeof fetch;

    render(
      <ToastProvider>
        <CosmicAlertsBell />
      </ToastProvider>,
    );

    await actFlush();

    // No toast (already toasted), no unread badge (already read), but the
    // event still shows in the panel.
    expect(screen.queryByText("Cosmic alert")).not.toBeInTheDocument();
    expect(screen.queryByTestId("unread-badge")).not.toBeInTheDocument();

    const bell = screen.getByRole("button", { name: "Notifications" });
    const { fireEvent } = require("@testing-library/react");
    fireEvent.click(bell);
    expect(screen.getByText("Mars enters Gemini")).toBeInTheDocument();
  });

  it("mark all read clears the badge and persists", async () => {
    window.localStorage.setItem(
      "coffeewithastro:alerts:events",
      JSON.stringify([
        {
          id: "ingress:Mars",
          kind: "ingress",
          planet: "Mars",
          detail: "Mars enters Gemini",
          severity: "info",
          observedOn: OBSERVED,
        },
      ]),
    );
    window.localStorage.setItem("coffeewithastro:alerts:read", "[]");
    window.localStorage.setItem("coffeewithastro:alerts:toasted", "[]");
    const previous = emptyTransitSnapshot(OBSERVED);
    previous.signIndices = { Mars: 2 };
    previous.retrograde = { Mars: false };
    window.localStorage.setItem("coffeewithastro:alerts:snapshot", JSON.stringify(previous));

    global.fetch = makeFetchMock({
      kundlis: [{ id: "k1" }],
      transitPlanets: [makePlanet({ name: "Mars", sign_index: 2, sign_name: "Gemini" })],
    }) as unknown as typeof fetch;

    const { fireEvent } = require("@testing-library/react");
    render(
      <ToastProvider>
        <CosmicAlertsBell />
      </ToastProvider>,
    );

    await actFlush();

    expect(screen.getByTestId("unread-badge")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Notifications, 1 unread" }));
    fireEvent.click(screen.getByRole("button", { name: "Mark all read" }));

    expect(screen.queryByTestId("unread-badge")).not.toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem("coffeewithastro:alerts:read")!)).toEqual([
      "ingress:Mars",
    ]);
  });

  it("transient chart failure keeps the previous snapshot intact", async () => {
    const previous = emptyTransitSnapshot("2026-09-06");
    previous.signIndices = { Mars: 1 };
    previous.retrograde = { Mars: false };
    window.localStorage.setItem("coffeewithastro:alerts:snapshot", JSON.stringify(previous));

    global.fetch = makeFetchMock({
      kundlis: [{ id: "k1" }],
      chartStatus: 502,
    }) as unknown as typeof fetch;

    render(
      <ToastProvider>
        <CosmicAlertsBell />
      </ToastProvider>,
    );

    await actFlush();

    expect(screen.queryByTestId("unread-badge")).not.toBeInTheDocument();
    // Snapshot untouched — next successful check diffs against the real baseline.
    expect(JSON.parse(window.localStorage.getItem("coffeewithastro:alerts:snapshot")!)).toEqual(
      previous,
    );
  });

  it("no kundlis: does not fetch a chart, no snapshot written", async () => {
    global.fetch = makeFetchMock({ kundlis: [] }) as unknown as typeof fetch;

    render(
      <ToastProvider>
        <CosmicAlertsBell />
      </ToastProvider>,
    );

    await actFlush();

    expect(global.fetch).toHaveBeenCalledTimes(1); // only /api/kundli
    expect(window.localStorage.getItem("coffeewithastro:alerts:snapshot")).toBeNull();
  });

  it("runs the transit check only once per session (no polling)", async () => {
    global.fetch = makeFetchMock({
      kundlis: [{ id: "k1" }],
      transitPlanets: [makePlanet({ name: "Mars", sign_index: 3 })],
    }) as unknown as typeof fetch;

    render(
      <ToastProvider>
        <CosmicAlertsBell />
      </ToastProvider>,
    );

    await actFlush();
    jest.advanceTimersByTime(60_000);

    expect(global.fetch).toHaveBeenCalledTimes(2); // kundli + chart, once each
  });
});

async function actFlush() {
  const { act } = await import("@testing-library/react");
  await act(async () => {
    await jest.runAllTimersAsync();
  });
}
