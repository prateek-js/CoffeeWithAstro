/**
 * @jest-environment jsdom
 */
/**
 * Tests for the client profile context (TASK-055): the provider publishes
 * the server-resolved profile, an absent/invalid value falls back to the
 * legacy ASTROLOGER experience, and useProfileCanAccess mirrors the
 * registry's pathname decision client-side.
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import { ProfileProvider, useProfile, useProfileCanAccess } from "./ProfileProvider";

function Probe({ pathname }: { pathname: string }) {
  const profile = useProfile();
  const canAccess = useProfileCanAccess(pathname);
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
});
