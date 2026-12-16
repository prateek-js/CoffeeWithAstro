/**
 * @jest-environment jsdom
 */
/**
 * Tests for KundliForm's in-place free-tier limit handling (Task F): a 403
 * kundli_limit_reached response shows the limit message + manage-charts
 * link on the form itself instead of redirecting to /dashboard/upgrade.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { KundliForm } from "./KundliForm";

const push = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

jest.mock("next-auth/react", () => ({
  useSession: () => ({ status: "authenticated" }),
}));

jest.mock("@/components/kundli/LocationAutocomplete", () => ({
  LocationAutocomplete: ({
    id,
    value,
    onChange,
  }: {
    id: string;
    value: string;
    onChange: (value: string) => void;
  }) => (
    <input
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-label="Place of birth"
    />
  ),
}));

function fillForm() {
  fireEvent.change(screen.getByLabelText("Name"), {
    target: { value: "Alice" },
  });
  fireEvent.change(screen.getByLabelText("Date of birth"), {
    target: { value: "1990-01-01" },
  });
  fireEvent.change(screen.getByLabelText("Time of birth"), {
    target: { value: "10:30" },
  });
  fireEvent.change(screen.getByLabelText("Place of birth"), {
    target: { value: "Bengaluru" },
  });
}

describe("KundliForm limit handling", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn();
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("redirects to the upgrade page is replaced by an in-place limit message with the limit from the API", async () => {
    mockedFetch.mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ error: "kundli_limit_reached", limit: 3 }),
    });

    render(<KundliForm mode="create" />);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: "Create kundli" }));

    await waitFor(() => {
      expect(screen.getByTestId("kundli-limit-message")).toBeInTheDocument();
    });
    expect(
      screen.getByText(/limit of 3 saved charts/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Manage saved charts →" }),
    ).toHaveAttribute("href", "/dashboard/kundlis");
    // The form keeps the user in place — no redirect to /dashboard/upgrade.
    expect(push).not.toHaveBeenCalled();
    // Values remain so a retry after deleting a chart is easy.
    expect(screen.getByLabelText("Name")).toHaveValue("Alice");
  });

  it("clears a previous limit message when the user submits again", async () => {
    mockedFetch
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: async () => ({ error: "kundli_limit_reached", limit: 3 }),
      })
      .mockResolvedValueOnce({ ok: true, status: 201, json: async () => ({ id: "k1" }) });

    render(<KundliForm mode="create" />);
    fillForm();

    fireEvent.click(screen.getByRole("button", { name: "Create kundli" }));
    await waitFor(() => {
      expect(screen.getByTestId("kundli-limit-message")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Create kundli" }));
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/dashboard/kundlis/k1");
    });
    expect(screen.queryByTestId("kundli-limit-message")).not.toBeInTheDocument();
  });

  it("shows a limit message without a number when the API omits the limit", async () => {
    mockedFetch.mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ error: "kundli_limit_reached" }),
    });

    render(<KundliForm mode="create" />);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: "Create kundli" }));

    await waitFor(() => {
      expect(screen.getByTestId("kundli-limit-message")).toBeInTheDocument();
    });
    expect(screen.getByText(/chart limit\./)).toBeInTheDocument();
    expect(screen.queryByText(/limit of \d+ saved charts/)).not.toBeInTheDocument();
  });

  it("keeps a public-chart revocation notice visible after a birth-data edit", async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: "k1", unpublished: true }),
    });
    render(<KundliForm mode="edit" kundliId="k1" />);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Edited birth details, so this chart is no longer public",
    );
    expect(push).not.toHaveBeenCalled();
  });

  it("edit mode is unaffected by the create-only limit flow", async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: "k1" }),
    });

    render(<KundliForm mode="edit" kundliId="k1" />);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(mockedFetch).toHaveBeenCalledWith(
        "/api/kundli/k1",
        expect.objectContaining({ method: "PATCH" }),
      );
    });
    expect(push).toHaveBeenCalledWith("/dashboard/kundlis/k1");
  });
});
