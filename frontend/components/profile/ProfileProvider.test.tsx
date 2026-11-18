/**
 * @jest-environment jsdom
 */
/**
 * Tests for the client profile context (TASK-055 + the override
 * follow-up): the provider publishes the server-resolved profile, an
 * absent/invalid value falls back to the legacy ASTROLOGER experience,
 * the admin's page-audience overrides are polled from /api/profile-pages
 * and honored by useProfileCanAccess.
 */
import "@testing-library/jest-dom";
import { render, screen, waitFor } from "@testing-library/react";

import { ProfileProvider, useProfile, useProfileCanAccess } from "./ProfileProvider";

function Probe({ pathname }: { pathname: string }) {
  const profile = useProfile();
  const canAccess = useProfileCanAccess()(pathname);
  return (
    <div>
      <span data-testid="profile">{profile}</span>
      <span data-testid="can-access">{String(canAccess)}</span>
    </div>
  );
}

describe("ProfileProvider (TASK-055)", () => {
  it("publishes the server-resolved profile", () => {
    render(
      <ProfileProvider profile="GENERAL">
        <Probe pathname="/dashboard/chart" />
      </ProfileProvider>,
    );

    expect(screen.getByTestId("profile")).toHaveTextContent("GENERAL");
    expect(screen.getByTestId("can-access")).toHaveTextContent("false");
  });

  it("falls back to the legacy profile without a provider (isolated use)", () => {
    render(<Probe pathname="/dashboard/chart" />);

    expect(screen.getByTestId("profile")).toHaveTextContent("ASTROLOGER");
    expect(screen.getByTestId("can-access")).toHaveTextContent("true");
  });

  it("treats an invalid provider value like no value", () => {
    render(
      <ProfileProvider profile={"WIZARD" as never}>
        <Probe pathname="/dashboard" />
      </ProfileProvider>,
    );

    expect(screen.getByTestId("profile")).toHaveTextContent("ASTROLOGER");
    expect(screen.getByTestId("can-access")).toHaveTextContent("true");
  });

  it("both-audience pages stay open for every profile", () => {
    render(
      <ProfileProvider profile="GENERAL">
        <Probe pathname="/dashboard/dream" />
      </ProfileProvider>,
    );

    expect(screen.getByTestId("can-access")).toHaveTextContent("true");
  });

  describe("page-audience override polling", () => {
    let mockedFetch: jest.Mock;

    beforeEach(() => {
      jest.clearAllMocks();
      mockedFetch = jest.fn().mockResolvedValue({ ok: false });
      global.fetch = mockedFetch as unknown as typeof fetch;
    });

    it("honors admin overrides once the poll lands: a GENERAL user can open an overridden page", async () => {
      mockedFetch.mockResolvedValue({
        ok: true,
        json: async () => ({ overrides: { "/dashboard/chart": "both" } }),
      });

      render(
        <ProfileProvider profile="GENERAL">
          <Probe pathname="/dashboard/chart" />
        </ProfileProvider>,
      );

      // Registry default blocks the GENERAL user from the chart page…
      expect(screen.getByTestId("can-access")).toHaveTextContent("false");

      // …and the polled override (chart → both) opens it.
      await waitFor(() =>
        expect(screen.getByTestId("can-access")).toHaveTextContent("true"),
      );
      expect(mockedFetch).toHaveBeenCalledWith("/api/profile-pages", { cache: "no-store" });
    });

    it("keeps the previous overrides when a poll fails (last-known-good)", async () => {
      let fail = false;
      mockedFetch.mockImplementation(() =>
        fail
          ? Promise.reject(new Error("network down"))
          : Promise.resolve({
              ok: true,
              json: async () => ({ overrides: { "/dashboard/chart": "both" } }),
            }),
      );

      const { rerender } = render(
        <ProfileProvider profile="GENERAL">
          <Probe pathname="/dashboard/chart" />
        </ProfileProvider>,
      );

      await waitFor(() =>
        expect(screen.getByTestId("can-access")).toHaveTextContent("true"),
      );

      fail = true;
      rerender(
        <ProfileProvider profile="GENERAL">
          <Probe pathname="/dashboard/chart" />
        </ProfileProvider>,
      );

      // The failed refresh leaves the last-known-good overrides in place;
      // the server gate remains authoritative regardless.
      expect(screen.getByTestId("can-access")).toHaveTextContent("true");
    });
  });
});
