/**
 * @jest-environment jsdom
 */
/**
 * Smoke test pinning the current behaviour of the admin Deployment Hub
 * page (added in Task 9 of the admin UI cleanup, before its conversion).
 * The page is purely informational, so there is no action to exercise —
 * it asserts on test ids, headings and the external dashboard links only,
 * so a restyle that keeps behaviour must keep it green.
 */
import "@testing-library/jest-dom";
import { render, screen, within } from "@testing-library/react";

import { DEPLOY_TARGETS } from "@/lib/deployment-targets";

import AdminDeploymentPage from "./page";

describe("AdminDeploymentPage smoke", () => {
  it("renders the title and one card per deploy target", () => {
    render(<AdminDeploymentPage />);

    expect(screen.getByRole("heading", { name: "Deployment Hub" })).toBeInTheDocument();

    const cards = screen.getAllByTestId("deploy-card");
    expect(cards).toHaveLength(DEPLOY_TARGETS.length);

    const first = within(cards[0]);
    expect(first.getByRole("heading", { name: DEPLOY_TARGETS[0].name })).toBeInTheDocument();
    expect(first.getByText(DEPLOY_TARGETS[0].platform)).toBeInTheDocument();
    expect(
      first.getByRole("link", { name: `Open ${DEPLOY_TARGETS[0].name} dashboard` }),
    ).toHaveAttribute("href", DEPLOY_TARGETS[0].dashboardUrl);
    expect(
      first.getByRole("link", { name: `Open ${DEPLOY_TARGETS[0].name} dashboard` }),
    ).toHaveAttribute("target", "_blank");
    for (const item of DEPLOY_TARGETS[0].checklist) {
      expect(first.getByText(item)).toBeInTheDocument();
    }
  });

  it("renders the environment-variable and migrations runbook sections", () => {
    render(<AdminDeploymentPage />);

    expect(
      screen.getByRole("heading", { name: "Environment variables" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Migrations & health checks" }),
    ).toBeInTheDocument();

    for (const target of DEPLOY_TARGETS) {
      // The target name appears in its card heading AND the env-vars table.
      expect(screen.getAllByText(target.name).length).toBeGreaterThan(0);
      for (const envVar of target.envVars) {
        expect(screen.getByText(envVar)).toBeInTheDocument();
      }
    }
  });
});
