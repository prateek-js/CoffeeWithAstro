import * as SecureStore from "expo-secure-store";

import {
  appendEvents,
  clearAlertInbox,
  loadAlertsState,
  persistEvents,
  persistReadIds,
  persistSnapshot,
} from "../alerts-storage";
import type { TransitEvent, TransitSnapshot } from "../transit-events";

jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    __store: store,
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void store.delete(k)),
  };
});

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;

const ev = (id: string): TransitEvent => ({
  id,
  kind: "ingress",
  planet: "Mars",
  detail: "Mars enters Leo",
  severity: "info",
  observedOn: "2026-10-19",
});
const snapshot: TransitSnapshot = { observedOn: "2026-10-19", signIndices: { Mars: 4 }, retrograde: { Mars: false } };

beforeEach(() => store.clear());

describe("alerts-storage", () => {
  it("loads empty defaults when nothing is stored", async () => {
    const state = await loadAlertsState();
    expect(state.events).toEqual([]);
    expect(state.readIds.size).toBe(0);
    expect(state.snapshot).toBeNull();
  });

  it("round-trips events, read ids and the snapshot", async () => {
    await persistEvents([ev("ingress:Mars")]);
    await persistReadIds(new Set(["ingress:Mars"]));
    await persistSnapshot(snapshot);
    const state = await loadAlertsState();
    expect(state.events).toEqual([ev("ingress:Mars")]);
    expect([...state.readIds]).toEqual(["ingress:Mars"]);
    expect(state.snapshot).toEqual(snapshot);
  });

  it("degrades corrupt records to empty and drops malformed events", async () => {
    store.set("coffeewithastro_alerts_events", JSON.stringify([ev("ok"), { id: 5 }, "junk"]));
    store.set("coffeewithastro_alerts_read", "{not json");
    store.set("coffeewithastro_alerts_snapshot", JSON.stringify({ observedOn: 1 }));
    const state = await loadAlertsState();
    expect(state.events.map((e) => e.id)).toEqual(["ok"]);
    expect(state.readIds.size).toBe(0);
    expect(state.snapshot).toBeNull();
  });

  it("appendEvents dedupes by id, keeps the earliest sighting, and persists", async () => {
    const first = await appendEvents([], [ev("a")]);
    const second = await appendEvents(first, [{ ...ev("a"), detail: "changed" }, ev("b")]);
    expect(second.map((e) => e.id)).toEqual(["a", "b"]);
    expect(second[0].detail).toBe("Mars enters Leo");
    expect((await loadAlertsState()).events.map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("clearAlertInbox removes events and read state but keeps the snapshot", async () => {
    await persistEvents([ev("a")]);
    await persistReadIds(new Set(["a"]));
    await persistSnapshot(snapshot);
    await clearAlertInbox();
    const state = await loadAlertsState();
    expect(state.events).toEqual([]);
    expect(state.readIds.size).toBe(0);
    expect(state.snapshot).toEqual(snapshot);
  });

  it("never throws when SecureStore fails", async () => {
    (SecureStore.getItemAsync as jest.Mock).mockRejectedValueOnce(new Error("boom"));
    (SecureStore.setItemAsync as jest.Mock).mockRejectedValueOnce(new Error("boom"));
    await expect(loadAlertsState()).resolves.toBeTruthy();
    await expect(persistEvents([ev("a")])).resolves.toBeUndefined();
  });
});
