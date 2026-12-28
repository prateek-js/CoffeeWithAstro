/** @jest-environment jsdom */

import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeToggle } from "@/components/chrome/ThemeToggle";
import { ThemeProvider } from "@/lib/theme-provider";

describe("ThemeToggle motion and target", () => {
  beforeEach(() => window.localStorage.clear());

  it("uses only a short eased thumb transform with an instant reduced-motion override", () => {
    render(<ThemeProvider initialTheme="cosmic-dark"><ThemeToggle /></ThemeProvider>);
    const toggle = screen.getByRole("switch", { name: "Switch to Stardust Latte theme" });
    const thumb = toggle.querySelector("span.relative.z-10");

    expect(toggle).toHaveClass("h-11", "w-16");
    expect(toggle).not.toHaveClass("transition-all");
    expect(thumb).toHaveClass("transition-transform", "duration-150", "ease-out", "motion-reduce:transition-none", "translate-x-0");
    expect(thumb).not.toHaveClass("ease-spring");
    expect(toggle).toHaveAttribute("aria-checked", "true");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(toggle).toHaveAccessibleName("Switch to Midnight Roast theme");
    expect(thumb).toHaveClass("translate-x-7");
  });
});
