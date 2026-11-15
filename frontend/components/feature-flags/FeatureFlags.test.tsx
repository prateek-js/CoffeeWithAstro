/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { act, render, screen, waitFor } from "@testing-library/react";

import { FeatureEntry, FeatureGate } from "@/components/feature-flags/FeatureGate";
import {
  FeatureFlagsProvider,
  useFeature,
  useFeatureAccess,
} from "@/components/feature-flags/FeatureFlagsProvider";
import { FEATURE_FLAG_POLL_MS, FEATURE_KEYS } from "@/lib/feature-flags";

let mockSessionStatus = "authenticated";
jest.mock("next-auth/react", () => ({
  useSession: () => ({ status: mockSessionStatus }),
}));

const fetchMock = jest.fn();

type Routes = { flags?: () => Promise<unknown>; subscription?: () => Promise<unknown> };
function route({ flags, subscription }: Routes) {
  fetchMock.mockImplementation((url: string) => {
    if (url === "/api/feature-flags") return flags ? flags() : Promise.reject(new Error("no route"));
    if (url === "/api/subscription") return subscription ? subscription() : Promise.reject(new Error("no route"));
    return Promise.reject(new Error(`unexpected ${url}`));
  });
}
const ok = (body: unknown) => Promise.resolve({ ok: true, status: 200, json: async () => body });
const flagsResponse = (mode: string) => () => ok({ flags: { navatara_report: mode } });

const callsTo = (url: string) => fetchMock.mock.calls.filter(([u]) => u === url).length;

function Probe() {
  const { access, mode } = useFeature("navatara_report");
  return (
    <div data-testid="probe">
      {access}:{mode ?? "none"}
    </div>
  );
}

const renderProbe = () =>
  render(
    <FeatureFlagsProvider>
      <Probe />
    </FeatureFlagsProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockSessionStatus = "authenticated";
  global.fetch = fetchMock as unknown as typeof fetch;
});

describe("FeatureFlagsProvider", () => {
  it("starts pending, then resolves the fetched mode", async () => {
    // family_charts is Premium by default and would need the tier, so free it here.
    route({ flags: () => ok({ flags: { navatara_report: "HIDDEN", family_charts: "FREE" } }) });
    renderProbe();

    expect(screen.getByTestId("probe")).toHaveTextContent("pending:none");
    await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("hidden:HIDDEN"));
    expect(callsTo("/api/subscription")).toBe(0); // tier not needed for non-PREMIUM flags
  });

  it("falls back to the defaults when the fetch fails", async () => {
    route({ flags: () => Promise.reject(new Error("offline")) });
    renderProbe();
    await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("available:FREE"));
  });

  it("falls back to the defaults on a non-OK response", async () => {
    route({ flags: () => Promise.resolve({ ok: false, status: 500, json: async () => ({}) }) });
    renderProbe();
    await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("available:FREE"));
  });

  it("ignores garbage from the server", async () => {
    route({ flags: () => ok({ flags: { navatara_report: "BANANA" } }) });
    renderProbe();
    await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("available:FREE"));
  });

  describe("PREMIUM flags", () => {
    it("unlock for premium users", async () => {
      route({ flags: flagsResponse("PREMIUM"), subscription: () => ok({ tier: "PREMIUM" }) });
      renderProbe();
      await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("available:PREMIUM"));
    });

    it("lock for free users", async () => {
      route({ flags: flagsResponse("PREMIUM"), subscription: () => ok({ tier: "FREE" }) });
      renderProbe();
      await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("locked:PREMIUM"));
    });

    it("stay pending until the tier is known", async () => {
      let resolveTier!: (value: unknown) => void;
      route({
        flags: flagsResponse("PREMIUM"),
        subscription: () => new Promise((resolve) => (resolveTier = resolve)),
      });
      renderProbe();

      await waitFor(() => expect(callsTo("/api/subscription")).toBe(1));
      expect(screen.getByTestId("probe")).toHaveTextContent("pending:PREMIUM");

      await act(async () => resolveTier({ ok: true, status: 200, json: async () => ({ tier: "PREMIUM" }) }));
      await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("available:PREMIUM"));
    });

    it("fail closed (locked) if the tier lookup errors or is not OK", async () => {
      route({ flags: flagsResponse("PREMIUM"), subscription: () => Promise.reject(new Error("x")) });
      renderProbe();
      await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("locked:PREMIUM"));

      route({
        flags: flagsResponse("PREMIUM"),
        subscription: () => Promise.resolve({ ok: false, status: 401, json: async () => ({}) }),
      });
      renderProbe();
      await waitFor(() => expect(screen.getAllByTestId("probe")[1]).toHaveTextContent("locked:PREMIUM"));
    });

    it("lock signed-out visitors without asking for a tier", async () => {
      mockSessionStatus = "unauthenticated";
      route({ flags: flagsResponse("PREMIUM") });
      renderProbe();
      await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("locked:PREMIUM"));
      expect(callsTo("/api/subscription")).toBe(0);
    });

    it("wait while the session is still loading", async () => {
      mockSessionStatus = "loading";
      route({ flags: flagsResponse("PREMIUM") });
      renderProbe();
      await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("pending:PREMIUM"));
      expect(callsTo("/api/subscription")).toBe(0);
    });
  });

  describe("live updates", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("polls and applies an admin change without a reload", async () => {
      let mode = "FREE";
      route({ flags: () => ok({ flags: { navatara_report: mode } }) });
      renderProbe();
      await act(async () => {});
      expect(screen.getByTestId("probe")).toHaveTextContent("available:FREE");

      mode = "DISABLED";
      await act(async () => {
        jest.advanceTimersByTime(FEATURE_FLAG_POLL_MS);
      });
      expect(screen.getByTestId("probe")).toHaveTextContent("disabled:DISABLED");
      expect(callsTo("/api/feature-flags")).toBe(2);
    });

    it("keeps the last good flags if a later poll fails", async () => {
      route({ flags: flagsResponse("HIDDEN") });
      renderProbe();
      await act(async () => {});
      expect(screen.getByTestId("probe")).toHaveTextContent("hidden:HIDDEN");

      route({ flags: () => Promise.reject(new Error("offline")) });
      await act(async () => {
        jest.advanceTimersByTime(FEATURE_FLAG_POLL_MS);
      });
      expect(screen.getByTestId("probe")).toHaveTextContent("hidden:HIDDEN");
    });

    it("refreshes when the window regains focus, and only when the tab is visible", async () => {
      route({ flags: flagsResponse("FREE") });
      renderProbe();
      await act(async () => {});
      expect(callsTo("/api/feature-flags")).toBe(1);

      await act(async () => {
        window.dispatchEvent(new Event("focus"));
      });
      expect(callsTo("/api/feature-flags")).toBe(2);

      const visibility = jest.spyOn(document, "visibilityState", "get");
      visibility.mockReturnValue("hidden");
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(callsTo("/api/feature-flags")).toBe(2);

      visibility.mockReturnValue("visible");
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(callsTo("/api/feature-flags")).toBe(3);
      visibility.mockRestore();
    });

    it("stops polling on unmount", async () => {
      route({ flags: flagsResponse("FREE") });
      const { unmount } = renderProbe();
      await act(async () => {});
      unmount();

      await act(async () => {
        jest.advanceTimersByTime(FEATURE_FLAG_POLL_MS * 3);
      });
      expect(callsTo("/api/feature-flags")).toBe(1);
    });
  });
});

describe("useFeature without a provider", () => {
  it("resolves against the registry defaults", () => {
    render(<Probe />);
    expect(screen.getByTestId("probe")).toHaveTextContent("available:FREE");
  });
});

describe("FeatureGate", () => {
  function gated() {
    return render(
      <FeatureFlagsProvider>
        <FeatureGate feature="navatara_report" title="Navatara Chakra">
          <p>secret content</p>
        </FeatureGate>
      </FeatureFlagsProvider>,
    );
  }

  it("renders children when available", async () => {
    route({ flags: flagsResponse("FREE") });
    gated();
    expect(await screen.findByText("secret content")).toBeInTheDocument();
  });

  it("renders an upgrade prompt with plan link when upgrade_premium is enabled", async () => {
    route({
      flags: () => ok({ flags: { navatara_report: "PREMIUM", upgrade_premium: "FREE" } }),
      subscription: () => ok({ tier: "FREE" }),
    });
    gated();
    expect(await screen.findByTestId("feature-locked-navatara_report")).toHaveTextContent(
      "Navatara Chakra is a Premium feature",
    );
    expect(screen.getByRole("link", { name: "See Premium plans" })).toHaveAttribute("href", "/dashboard/upgrade");
    expect(screen.queryByText("secret content")).not.toBeInTheDocument();
  });

  it("hides the See Premium plans link when upgrade_premium is HIDDEN", async () => {
    route({ flags: flagsResponse("PREMIUM"), subscription: () => ok({ tier: "FREE" }) });
    gated();
    expect(await screen.findByTestId("feature-locked-navatara_report")).toHaveTextContent(
      "Navatara Chakra is a Premium feature",
    );
    expect(screen.queryByRole("link", { name: "See Premium plans" })).not.toBeInTheDocument();
  });

  it("renders an unavailable notice, not the content, when disabled", async () => {
    route({ flags: flagsResponse("DISABLED") });
    gated();
    expect(await screen.findByTestId("feature-disabled-navatara_report")).toHaveTextContent("temporarily unavailable");
    expect(screen.queryByText("secret content")).not.toBeInTheDocument();
  });

  it.each(["HIDDEN"])("renders nothing when %s, and nothing while pending", async (mode) => {
    route({ flags: flagsResponse(mode) });
    const { container } = gated();
    expect(container).toBeEmptyDOMElement(); // pending
    await waitFor(() => expect(callsTo("/api/feature-flags")).toBe(1));
    await act(async () => {});
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText("secret content")).not.toBeInTheDocument();
  });
});

describe("FeatureGate whenHidden", () => {
  function page(whenHidden?: "nothing" | "notice") {
    return render(
      <FeatureFlagsProvider>
        <FeatureGate feature="dream_oracle" title="Dream Oracle" whenHidden={whenHidden}>
          <p>page content</p>
        </FeatureGate>
      </FeatureFlagsProvider>,
    );
  }
  const dreamFlags = (mode: string) => () => ok({ flags: { dream_oracle: mode } });

  it('shows a "not available" notice for a hidden page when asked (direct URL / stale link)', async () => {
    route({ flags: dreamFlags("HIDDEN") });
    page("notice");
    expect(await screen.findByTestId("feature-hidden-dream_oracle")).toHaveTextContent("isn't available right now");
    expect(screen.getByTestId("feature-hidden-dream_oracle")).toHaveTextContent("Dream Oracle has been turned off");
    expect(screen.queryByText("page content")).not.toBeInTheDocument();
  });

  it("still renders nothing for a hidden block by default", async () => {
    route({ flags: dreamFlags("HIDDEN") });
    const { container } = page();
    await waitFor(() => expect(callsTo("/api/feature-flags")).toBe(1));
    await act(async () => {});
    expect(container).toBeEmptyDOMElement();
  });

  it("does not flash the notice while still pending", () => {
    route({ flags: () => new Promise(() => {}) });
    const { container } = page("notice");
    expect(container).toBeEmptyDOMElement();
  });
});

describe("FeatureEntry", () => {
  function entry() {
    return render(
      <FeatureFlagsProvider>
        <FeatureEntry feature="coffee_reader">
          <a href="/coffee">Coffee Reader</a>
        </FeatureEntry>
      </FeatureFlagsProvider>,
    );
  }
  const coffee = (mode: string) => () => ok({ flags: { coffee_reader: mode } });

  it("shows the entry when the feature is free", async () => {
    route({ flags: coffee("FREE") });
    entry();
    expect(await screen.findByRole("link", { name: "Coffee Reader" })).toBeInTheDocument();
  });

  it.each(["DISABLED"])("keeps the entry when %s so the destination can explain", async (mode) => {
    route({ flags: coffee(mode) });
    entry();
    expect(await screen.findByRole("link", { name: "Coffee Reader" })).toBeInTheDocument();
  });

  it("keeps the entry for a locked (premium) feature", async () => {
    route({ flags: coffee("PREMIUM"), subscription: () => ok({ tier: "FREE" }) });
    entry();
    expect(await screen.findByRole("link", { name: "Coffee Reader" })).toBeInTheDocument();
  });

  it("drops the entry when hidden, and while still pending", async () => {
    route({ flags: coffee("HIDDEN") });
    entry();
    expect(screen.queryByRole("link", { name: "Coffee Reader" })).not.toBeInTheDocument(); // pending
    await waitFor(() => expect(callsTo("/api/feature-flags")).toBe(1));
    await act(async () => {});
    expect(screen.queryByRole("link", { name: "Coffee Reader" })).not.toBeInTheDocument();
  });
});

describe("useFeatureAccess", () => {
  function AccessProbe() {
    const access = useFeatureAccess();
    return <div data-testid="map">{JSON.stringify(access)}</div>;
  }
  const mapOf = () => JSON.parse(screen.getByTestId("map").textContent ?? "{}") as Record<string, string>;

  it("covers every registered flag", () => {
    render(<AccessProbe />);
    expect(Object.keys(mapOf()).sort()).toEqual([...FEATURE_KEYS].sort());
  });

  it("resolves each flag independently", async () => {
    route({ flags: () => ok({ flags: { kp_table: "HIDDEN", three_d_chart: "DISABLED", dream_oracle: "PREMIUM" } }), subscription: () => ok({ tier: "FREE" }) });
    render(
      <FeatureFlagsProvider>
        <AccessProbe />
      </FeatureFlagsProvider>,
    );
    await waitFor(() => expect(mapOf().kp_table).toBe("hidden"));
    await waitFor(() => expect(mapOf().dream_oracle).toBe("locked"));
    expect(mapOf()).toMatchObject({
      three_d_chart: "disabled",
      navatara_report: "available",
      daily_brew: "available",
    });
  });

  it("is all pending until flags load", () => {
    route({ flags: () => new Promise(() => {}) });
    render(
      <FeatureFlagsProvider>
        <AccessProbe />
      </FeatureFlagsProvider>,
    );
    expect(Object.values(mapOf()).every((access) => access === "pending")).toBe(true);
  });
});
