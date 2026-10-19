import { act, render, waitFor } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import { useEffect } from "react";
import { Text } from "react-native";

import { fetchTransitChart } from "../api";
import { TransitAlertsProvider, useTransitAlerts, type TransitAlertsContextValue } from "../transit-alerts";
import { todayIsoDate, type TransitSnapshot } from "../transit-events";

jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    __store: store,
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void store.delete(k)),
  };
});
jest.mock("../api", () => ({ fetchTransitChart: jest.fn() }));

const mockAuth = { token: "tok" as string | null };
const mockActive = { activeKundli: { id: "k1" } as { id: string } | null };
jest.mock("../auth", () => ({ useAuth: () => mockAuth }));
jest.mock("../active-kundli", () => ({ useActiveKundli: () => mockActive }));

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const fetchMock = fetchTransitChart as jest.Mock;

const planet = (name: string, sign_index: number, sign_name: string, retrograde = false) => ({
  name,
  sign_index,
  sign_name,
  retrograde,
});

const latest: { ctx: TransitAlertsContextValue | null } = { ctx: null };
function Probe() {
  const value = useTransitAlerts();
  useEffect(() => {
    latest.ctx = value;
  });
  return <Text testID="unread">{value.unreadCount}</Text>;
}
const ctx = () => latest.ctx as TransitAlertsContextValue;
const mount = () =>
  render(
    <TransitAlertsProvider>
      <Probe />
    </TransitAlertsProvider>,
  );

const seedSnapshot = (snapshot: TransitSnapshot) =>
  store.set("coffeewithastro_alerts_snapshot", JSON.stringify(snapshot));
const yesterday: TransitSnapshot = {
  observedOn: "2000-01-01",
  signIndices: { Mars: 3, Saturn: 11 },
  retrograde: { Mars: false, Saturn: false },
};

beforeEach(() => {
  store.clear();
  fetchMock.mockReset();
  mockAuth.token = "tok";
  mockActive.activeKundli = { id: "k1" };
});

describe("TransitAlertsProvider", () => {
  it("establishes a baseline on the first observation without emitting events", async () => {
    fetchMock.mockResolvedValue({ transit_planets: [planet("Mars", 4, "Leo")] });
    const view = mount();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("tok", "k1", todayIsoDate(), "P"));
    await waitFor(() => expect(store.has("coffeewithastro_alerts_snapshot")).toBe(true));
    expect(view.getByTestId("unread").props.children).toBe(0);
    expect(ctx().events).toEqual([]);
  });

  it("detects ingress and retrograde changes against the persisted snapshot", async () => {
    seedSnapshot(yesterday);
    fetchMock.mockResolvedValue({
      transit_planets: [planet("Mars", 4, "Leo"), planet("Saturn", 11, "Pisces", true)],
    });
    const view = mount();
    await waitFor(() => expect(view.getByTestId("unread").props.children).toBe(2));
    expect(ctx().events.map((e) => e.id).sort()).toEqual(["ingress:Mars", "retrograde:Saturn"]);
    expect(JSON.parse(store.get("coffeewithastro_alerts_events")!)).toHaveLength(2);
  });

  it("marks one read, then all read, and persists the read ids", async () => {
    seedSnapshot(yesterday);
    fetchMock.mockResolvedValue({
      transit_planets: [planet("Mars", 4, "Leo"), planet("Saturn", 11, "Pisces", true)],
    });
    const view = mount();
    await waitFor(() => expect(view.getByTestId("unread").props.children).toBe(2));

    act(() => ctx().markRead("ingress:Mars"));
    expect(view.getByTestId("unread").props.children).toBe(1);
    expect(JSON.parse(store.get("coffeewithastro_alerts_read")!)).toEqual(["ingress:Mars"]);

    act(() => ctx().markAllRead());
    expect(view.getByTestId("unread").props.children).toBe(0);
    expect(JSON.parse(store.get("coffeewithastro_alerts_read")!).sort()).toEqual([
      "ingress:Mars",
      "retrograde:Saturn",
    ]);
  });

  it("clear empties the inbox but keeps the snapshot", async () => {
    seedSnapshot(yesterday);
    fetchMock.mockResolvedValue({ transit_planets: [planet("Mars", 4, "Leo")] });
    const view = mount();
    await waitFor(() => expect(view.getByTestId("unread").props.children).toBe(1));

    act(() => ctx().clearAll());
    await waitFor(() => expect(store.has("coffeewithastro_alerts_events")).toBe(false));
    expect(ctx().events).toEqual([]);
    expect(store.has("coffeewithastro_alerts_snapshot")).toBe(true);
  });

  it("restores a persisted inbox and read state on launch", async () => {
    store.set(
      "coffeewithastro_alerts_events",
      JSON.stringify([
        { id: "ingress:Mars", kind: "ingress", planet: "Mars", detail: "Mars enters Leo", severity: "info", observedOn: "2026-10-01" },
      ]),
    );
    fetchMock.mockResolvedValue({ transit_planets: [] });
    const view = mount();
    await waitFor(() => expect(view.getByTestId("unread").props.children).toBe(1));
  });

  it("does not fetch without a token or an active kundli", async () => {
    mockAuth.token = null;
    mount();
    await act(async () => {});
    mockAuth.token = "tok";
    mockActive.activeKundli = null;
    mount();
    await act(async () => {});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps the old snapshot and stays quiet when the transit fetch fails", async () => {
    seedSnapshot(yesterday);
    fetchMock.mockRejectedValue(new Error("network"));
    const view = mount();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await act(async () => {});
    expect(view.getByTestId("unread").props.children).toBe(0);
    expect(JSON.parse(store.get("coffeewithastro_alerts_snapshot")!).observedOn).toBe("2000-01-01");
  });
});
