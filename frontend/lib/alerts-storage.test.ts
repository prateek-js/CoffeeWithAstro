/**
 * @jest-environment jsdom
 */
import {
  appendEvents,
  clearAllAlertStorage,
  emptyAlertsState,
  loadAlertsState,
  persistEvents,
  persistReadIds,
  persistSnapshot,
  persistToastedIds,
} from "./alerts-storage";
import { emptyTransitSnapshot, type TransitEvent } from "./transit-events";

const EVENT: TransitEvent = {
  id: "ingress:Mars",
  kind: "ingress",
  planet: "Mars",
  detail: "Mars enters Gemini",
  severity: "info",
  observedOn: "2026-09-07",
};

const OTHER: TransitEvent = {
  ...EVENT,
  id: "retrograde:Saturn",
  kind: "retrograde",
  planet: "Saturn",
  detail: "Saturn stations retrograde",
  severity: "warning",
  observedOn: "2026-09-06",
};

describe("alerts-storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("loadAlertsState returns empty state when nothing is stored", () => {
    expect(loadAlertsState()).toEqual(emptyAlertsState());
  });

  it("round-trips events, readIds, snapshot, and toastedIds", () => {
    const snapshot = emptyTransitSnapshot("2026-09-07");
    snapshot.signIndices = { Mars: 2 };
    snapshot.retrograde = { Mars: false };

    persistEvents([EVENT, OTHER]);
    persistReadIds(new Set(["ingress:Mars"]));
    persistSnapshot(snapshot);
    persistToastedIds(new Set(["ingress:Mars"]));

    const state = loadAlertsState();
    expect(state.events).toEqual([EVENT, OTHER]);
    expect(state.readIds).toEqual(new Set(["ingress:Mars"]));
    expect(state.snapshot).toEqual(snapshot);
    expect(state.toastedIds).toEqual(new Set(["ingress:Mars"]));
  });

  it("drops malformed event records instead of crashing", () => {
    window.localStorage.setItem(
      "coffeewithastro:alerts:events",
      JSON.stringify([EVENT, { nope: true }, null, "string", { id: 42 }]),
    );
    const state = loadAlertsState();
    expect(state.events).toEqual([EVENT]);
  });

  it("degrades to empty state on corrupt JSON", () => {
    window.localStorage.setItem("coffeewithastro:alerts:events", "{not json");
    window.localStorage.setItem("coffeewithastro:alerts:read", "{not json");
    window.localStorage.setItem("coffeewithastro:alerts:snapshot", "{not json");
    window.localStorage.setItem("coffeewithastro:alerts:toasted", "{not json");
    expect(loadAlertsState()).toEqual(emptyAlertsState());
  });

  it("rejects a snapshot missing required fields", () => {
    window.localStorage.setItem(
      "coffeewithastro:alerts:snapshot",
      JSON.stringify({ observedOn: "2026-09-07" }),
    );
    expect(loadAlertsState().snapshot).toBeNull();
  });

  it("appendEvents merges and dedupes via mergeAlerts", () => {
    persistEvents([EVENT]);
    const merged = appendEvents([EVENT], [EVENT, OTHER]);
    expect(merged).toEqual([EVENT, OTHER]);
    expect(JSON.parse(window.localStorage.getItem("coffeewithastro:alerts:events")!)).toEqual([
      EVENT,
      OTHER,
    ]);
  });

  it("appendEvents is a no-op (no persist) with no incoming events", () => {
    window.localStorage.setItem("coffeewithastro:alerts:events", "sentinel");
    expect(appendEvents([], [])).toEqual([]);
    expect(window.localStorage.getItem("coffeewithastro:alerts:events")).toBe("sentinel");
  });

  it("clearAllAlertStorage removes all four keys", () => {
    persistEvents([EVENT]);
    persistReadIds(new Set(["x"]));
    persistSnapshot(emptyTransitSnapshot("2026-09-07"));
    persistToastedIds(new Set(["x"]));

    clearAllAlertStorage();

    expect(loadAlertsState()).toEqual(emptyAlertsState());
    expect(window.localStorage.length).toBe(0);
  });
});
