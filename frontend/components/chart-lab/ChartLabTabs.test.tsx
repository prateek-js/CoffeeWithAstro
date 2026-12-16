/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { ChartLabTabs } from "./ChartLabTabs";

jest.mock("./PracticeTab", () => ({
  PracticeTab: ({ initialText, profile }: { initialText?: string; profile: string }) => (
    <div data-testid="practice-tab" data-profile={profile}>{initialText}</div>
  ),
}));

jest.mock("./MomentTab", () => ({
  MomentTab: ({ chartCount, maxFreeKundlis, showUpgrade, profile }: {
    chartCount: number; maxFreeKundlis: number | null; showUpgrade: boolean; profile: string;
  }) => (
    <div data-testid="moment-tab" data-profile={profile}>
      {chartCount}/{maxFreeKundlis}/{showUpgrade ? "upgrade" : "no-upgrade"}
    </div>
  ),
}));

describe("ChartLabTabs", () => {
  const props = {
    profile: "GENERAL" as const,
    chartCount: 2,
    maxFreeKundlis: 5,
    showUpgrade: true,
  };

  it("hydrates Practice from a shared link and switches to Moment", () => {
    render(<ChartLabTabs {...props} initialText="Moon & 😀" />);
    expect(screen.getByRole("tab", { name: "Practice" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("practice-tab")).toHaveTextContent("Moon & 😀");
    expect(screen.getByTestId("practice-tab")).toHaveAttribute("data-profile", "GENERAL");

    fireEvent.click(screen.getByRole("tab", { name: "Moment" }));
    expect(screen.queryByTestId("practice-tab")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Moment" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("tab", { name: "Practice" })).toHaveAttribute("tabindex", "-1");
    fireEvent.keyDown(screen.getByRole("tab", { name: "Moment" }), { key: "ArrowLeft" });
    expect(screen.getByRole("tab", { name: "Practice" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Practice" })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("tab", { name: "Practice" }), { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Moment" })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("tab", { name: "Moment" }));
    expect(screen.queryByTestId("practice-tab")).not.toBeInTheDocument();
    expect(screen.getByTestId("moment-tab")).toHaveTextContent("2/5/upgrade");
    expect(screen.getByTestId("moment-tab")).toHaveAttribute("data-profile", "GENERAL");
  });

  it("can start on Moment without Practice text and switches back", () => {
    render(<ChartLabTabs {...props} initialTab="moment" />);
    expect(screen.getByTestId("moment-tab")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Practice" }));
    expect(screen.getByTestId("practice-tab")).toHaveTextContent("");
  });
});
