/** @jest-environment jsdom */

import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import type { SkyOverheadResponse, SkyPlace } from "@/lib/local-sky-contract";
import { formatSkyLocalTime } from "@/lib/local-sky-present";
import { SkyOverheadCard } from "@/components/home/SkyOverheadCard";

const PLACE: SkyPlace = {
  label: "Bengaluru, Karnataka, India",
  lat: 12.9715987,
  lng: 77.5945667,
  placeKind: "locality",
};

function payload(asOf = "2026-12-28T17:12:34.123456Z"): SkyOverheadResponse {
  const names = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
  const bodies = names.map((name, index) => ({
    body: name as SkyOverheadResponse["bodies"][number]["body"],
    trueAltitudeDeg: index === 0 ? 18.25 : index === 1 ? -8.44 : index === 2 ? 0 : 30 + index,
    azimuthDeg: index === 0 ? 247.54 : index === 1 ? 52.04 : 90 + index,
    aboveHorizon: index !== 1 && index !== 2,
  })) as SkyOverheadResponse["bodies"];
  return {
    asOf,
    timeZoneName: "Asia/Kolkata",
    timeDisplayBasis: "selected-place",
    altitudeModel: "geometric-sea-level",
    bodies,
  };
}

describe("SkyOverheadCard", () => {
  it("shows resolved place, full-precision request source rounded only for display, and selected zone", () => {
    render(<SkyOverheadCard place={PLACE} payload={payload()} isUpdating={false} requestedAsOf={null} error={null} />);

    expect(screen.getByRole("heading", { name: `Sky at ${PLACE.label}` })).toBeInTheDocument();
    expect(screen.getByText("Observer: 12.9716° N, 77.5946° E")).toBeInTheDocument();
    expect(screen.getByText("Asia/Kolkata")).toBeInTheDocument();
    expect(screen.queryByText(/local timezone unavailable/i)).not.toBeInTheDocument();
  });

  it("renders exactly seven physical bodies with signed horizon text and numeric compass bearings", () => {
    render(<SkyOverheadCard place={PLACE} payload={payload()} isUpdating={false} requestedAsOf={null} error={null} />);

    const rows = screen.getAllByTestId("overhead-body-row");
    expect(rows).toHaveLength(7);
    expect(rows.map((row) => row.getAttribute("data-body"))).toEqual([
      "Sun",
      "Moon",
      "Mercury",
      "Venus",
      "Mars",
      "Jupiter",
      "Saturn",
    ]);
    expect(rows[0]).toHaveTextContent("+18.3° above horizon");
    expect(rows[0]).toHaveTextContent("WSW (247.5°)");
    expect(rows[1]).toHaveTextContent("-8.4° below horizon");
    expect(rows[2]).toHaveTextContent("0.0° below horizon");
    expect(screen.queryByTestId("overhead-body-row[data-body='Rahu']")).not.toBeInTheDocument();
    expect(screen.queryByTestId("overhead-body-row[data-body='Ketu']")).not.toBeInTheDocument();
  });

  it("qualifies administrative representative points and explains physical rather than visible sky", () => {
    render(
      <SkyOverheadCard
        place={{ ...PLACE, label: "Karnataka, India", placeKind: "administrative-area" }}
        payload={payload()}
        isUpdating={false} requestedAsOf={null}
        error={null}
      />,
    );

    expect(
      screen.getByText("Provider representative point; not representative of the entire region."),
    ).toBeInTheDocument();
    expect(screen.getByText(/geometric altitude with no weather\/refraction adjustment/i)).toBeInTheDocument();
    expect(screen.getByText(/above the horizon does not guarantee visibility/i)).toBeInTheDocument();
    expect(screen.getByText(/Rahu and Ketu are orbital nodes, not physical objects/i)).toBeInTheDocument();
  });

  it("does not imply that an unknown place kind is a precise city centre", () => {
    render(
      <SkyOverheadCard
        place={{ ...PLACE, placeKind: "other" }}
        payload={payload()}
        isUpdating={false} requestedAsOf={null}
        error={null}
      />,
    );
    expect(screen.getByText(/precise locality centre not confirmed/i)).toBeInTheDocument();
  });

  it("shows the exact UTC fallback warning", () => {
    render(
      <SkyOverheadCard
        place={PLACE}
        payload={{ ...payload(), timeZoneName: null, timeDisplayBasis: "utc-fallback" }}
        isUpdating={false} requestedAsOf={null}
        error={null}
      />,
    );
    expect(screen.getByText("Local timezone unavailable; displaying UTC")).toBeInTheDocument();
    expect(screen.getByText("UTC")).toBeInTheDocument();
  });

  it("labels retained same-place rows as previous values while updating", () => {
    render(<SkyOverheadCard place={PLACE} payload={payload()} isUpdating requestedAsOf={null} error={null} />);
    expect(screen.getByRole("status")).toHaveTextContent(/updating.*previous values/i);
    expect(screen.getAllByTestId("overhead-body-row")).toHaveLength(7);
  });

  it("renders an honest cold-start state with no fake planet rows", () => {
    render(<SkyOverheadCard place={PLACE} payload={null} isUpdating requestedAsOf={null} error={null} />);
    expect(screen.getByRole("status")).toHaveTextContent(/finding the sky for this place/i);
    expect(screen.queryAllByTestId("overhead-body-row")).toHaveLength(0);
  });

  it("keeps hostile provider label text escaped without creating HTML elements", () => {
    const hostileLabel = "<img src=x onerror=window.__skyLabelExecuted=true><script>bad()</script>";
    const { container } = render(
      <SkyOverheadCard
        place={{ ...PLACE, label: hostileLabel }}
        payload={payload()}
        isUpdating={false} requestedAsOf={null}
        error={null}
      />,
    );
    expect(screen.getByRole("heading", { name: `Sky at ${hostileLabel}` })).toHaveTextContent(hostileLabel);
    expect(container.querySelector("img, script")).toBeNull();
  });

  it("labels the exact requested UTC instant during cold pending without fake rows", () => {
    render(<SkyOverheadCard place={PLACE} payload={null} isUpdating requestedAsOf="2026-12-28T17:00:00.000Z" error={null} />);
    expect(screen.getByText("Target shared instant (UTC):", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("2026-12-28T17:00:00.000Z")).toHaveAttribute("datetime", "2026-12-28T17:00:00.000Z");
    expect(screen.queryByText("Asia/Kolkata")).not.toBeInTheDocument();
    expect(screen.queryAllByTestId("overhead-body-row")).toHaveLength(0);
  });

  it("keeps the genuine old reading beside the distinct new UTC target, then removes the target on settlement", () => {
    const { rerender } = render(
      <SkyOverheadCard place={PLACE} payload={payload("2026-12-28T17:00:00.000Z")} isUpdating requestedAsOf="2026-12-28T17:00:01.000Z" error={null} />,
    );
    expect(screen.getByText(formatSkyLocalTime(payload("2026-12-28T17:00:00.000Z")).text, { exact: false })).toBeInTheDocument();
    expect(screen.getByText("2026-12-28T17:00:01.000Z")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/updating.*previous values/i);
    expect(screen.getAllByTestId("overhead-body-row")).toHaveLength(7);

    rerender(<SkyOverheadCard place={PLACE} payload={payload("2026-12-28T17:00:01.000Z")} isUpdating={false} requestedAsOf={null} error={null} />);
    expect(screen.queryByText(/Target shared instant/)).not.toBeInTheDocument();
  });

  it("surfaces failures with recovery and no stale zero-data rows", () => {
    const onRetry = jest.fn();
    render(
      <SkyOverheadCard
        place={PLACE}
        payload={null}
        isUpdating={false} requestedAsOf={null}
        error="The local sky is unavailable. Try again."
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/local sky is unavailable/i);
    expect(screen.queryAllByTestId("overhead-body-row")).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Copy error details" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("never copies an uninspected error prop, place or coordinates", async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const rawError = "private-provider-payload 12.9715987 77.5945667";
    render(<SkyOverheadCard place={PLACE} payload={null} isUpdating={false} requestedAsOf={null} error={rawError} />);
    const copy = screen.getByRole("button", { name: "Copy error details" });
    copy.focus();
    fireEvent.click(copy);
    expect(await screen.findByRole("button", { name: "Copied error details" })).toHaveFocus();
    const details = writeText.mock.calls[0][0] as string;
    expect(details).toContain("Error family: sky-request-failed");
    expect(details).toContain("Public route: /api/sky/overhead");
    expect(details).toContain("not a server trace ID");
    for (const unsafe of [rawError, "private-provider-payload", PLACE.label, String(PLACE.lat), String(PLACE.lng)]) {
      expect(details).not.toContain(unsafe);
    }
  });
});
