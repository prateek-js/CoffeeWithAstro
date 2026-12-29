/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";

jest.mock("next-auth/react", () => ({
  signIn: jest.fn().mockResolvedValue(undefined),
}));

import { signIn } from "next-auth/react";
import { HomeAuthButton, QuickGoogleSignInButton } from "./HomeAuthButton";

const signInMock = signIn as jest.Mock;

describe("HomeAuthButton & QuickGoogleSignInButton", () => {
  beforeEach(() => {
    signInMock.mockClear();
  });

  it("opens an inline Sign In dialog without navigating away and starts Google OAuth in one click", () => {
    render(<HomeAuthButton isSignedIn={false} />);

    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));
    expect(screen.getByRole("dialog", { name: "Open your personal chart" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(signInMock).toHaveBeenCalledWith("google", { callbackUrl: "/dashboard" });
  });

  it("closes the inline dialog on Escape", () => {
    render(<HomeAuthButton isSignedIn={false} />);

    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders a direct Dashboard link when the visitor is already signed in", () => {
    render(<HomeAuthButton isSignedIn userName="Prateek" />);

    const link = screen.getByRole("link", { name: "Dashboard" });
    expect(link).toHaveAttribute("href", "/dashboard");
    expect(screen.queryByRole("button", { name: "Sign In" })).not.toBeInTheDocument();
  });

  it("starts Google sign-in directly from QuickGoogleSignInButton", () => {
    render(<QuickGoogleSignInButton isSignedIn={false} label="Brew My Personal Chart" />);

    fireEvent.click(screen.getByRole("button", { name: "Brew My Personal Chart" }));
    expect(signInMock).toHaveBeenCalledWith("google", { callbackUrl: "/dashboard" });
  });
});
