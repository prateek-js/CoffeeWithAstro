/** @jest-environment jsdom */

import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

jest.mock("@/app/(auth)/signin/actions", () => ({
  integrationSignInAction: jest.fn(),
}));

import { integrationSignInAction } from "@/app/(auth)/signin/actions";
import { IntegrationSignInForm } from "./IntegrationSignInForm";

const mockedAction = integrationSignInAction as unknown as jest.Mock;

function submitCredentials() {
  fireEvent.change(screen.getByLabelText("Integration username"), {
    target: { value: "acme.partner" },
  });
  fireEvent.change(screen.getByLabelText("Integration password"), {
    target: { value: "correct-horse-battery-staple" },
  });
  fireEvent.submit(screen.getByRole("button", { name: "Sign in as integration" }).closest("form")!);
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("IntegrationSignInForm", () => {
  it("labels integration credentials separately and submits the callback with FormData", async () => {
    mockedAction.mockResolvedValue(undefined);
    render(<IntegrationSignInForm callbackUrl="/dashboard/dream" />);

    expect(screen.getByRole("heading", { name: "Integration accounts" })).toBeInTheDocument();
    expect(screen.getByLabelText("Integration password")).toHaveAttribute("type", "password");
    submitCredentials();

    await waitFor(() => expect(mockedAction).toHaveBeenCalledTimes(1));
    const [callbackUrl, formData] = mockedAction.mock.calls[0] as [string, FormData];
    expect(callbackUrl).toBe("/dashboard/dream");
    expect(formData.get("login")).toBe("acme.partner");
    expect(formData.get("password")).toBe("correct-horse-battery-staple");
  });

  it("shows only a generic form failure and clears it when credentials change", async () => {
    mockedAction.mockRejectedValue(new Error("disabled account secret-marker"));
    render(<IntegrationSignInForm callbackUrl="/dashboard" />);

    submitCredentials();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Invalid integration credentials.");
    expect(alert).not.toHaveTextContent("disabled");
    expect(alert).not.toHaveTextContent("secret-marker");

    fireEvent.change(screen.getByLabelText("Integration username"), {
      target: { value: "acme.changed" },
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
