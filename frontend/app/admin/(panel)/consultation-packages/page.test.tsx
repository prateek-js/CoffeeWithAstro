/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import type { AdminConsultationPackage } from "@/types/consultation-package";

import AdminConsultationPackagesPage from "./page";

function makePkg(overrides: Partial<AdminConsultationPackage> = {}): AdminConsultationPackage {
  return {
    id: "general-phone",
    title: "General Consultation on Phone",
    price_inr: 250,
    sort_order: 0,
    duration: "15-20 min phone call",
    scope: "Single focus area",
    summary: "Focused guidance.",
    includes: ["Direct phone consultation", "Dasha check"],
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

const TWO = () => [
  makePkg(),
  makePkg({ id: "deep-dive", title: "Deep Dive", price_inr: 502, sort_order: 1 }),
];

function ok(body: unknown, status = 200) {
  return { ok: true, status, json: async () => body };
}

describe("AdminConsultationPackagesPage", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn();
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  async function renderLoaded(rows = TWO()) {
    mockedFetch.mockResolvedValueOnce(ok(rows));
    render(<AdminConsultationPackagesPage />);
    await screen.findByTestId("package-row-general-phone");
  }

  it("loads and renders every package from the admin endpoint", async () => {
    await renderLoaded();

    expect(mockedFetch).toHaveBeenCalledWith("/api/admin/consultation-packages");
    expect(screen.getByTestId("package-title-general-phone")).toHaveValue(
      "General Consultation on Phone",
    );
    expect(screen.getByTestId("package-price-general-phone")).toHaveValue(250);
    expect(screen.getByTestId("package-includes-general-phone")).toHaveValue(
      "Direct phone consultation\nDasha check",
    );
    expect(screen.getByTestId("package-row-deep-dive")).toBeInTheDocument();
  });

  it("shows a load error when the fetch fails", async () => {
    mockedFetch.mockResolvedValueOnce({ ok: false });
    render(<AdminConsultationPackagesPage />);

    expect(await screen.findByText("Failed to load consultation packages.")).toBeInTheDocument();
  });

  it("saves an edited price with a PATCH and shows the saved value", async () => {
    await renderLoaded();
    mockedFetch.mockResolvedValueOnce(ok(makePkg({ price_inr: 275 })));

    fireEvent.change(screen.getByTestId("package-price-general-phone"), {
      target: { value: "275" },
    });
    fireEvent.click(screen.getByTestId("package-save-general-phone"));

    await waitFor(() =>
      expect(mockedFetch).toHaveBeenCalledWith(
        "/api/admin/consultation-packages/general-phone",
        expect.objectContaining({ method: "PATCH" }),
      ),
    );
    const [, init] = mockedFetch.mock.calls[1];
    expect(JSON.parse(init.body)).toEqual({
      title: "General Consultation on Phone",
      price_inr: 275,
      duration: "15-20 min phone call",
      scope: "Single focus area",
      summary: "Focused guidance.",
      includes: ["Direct phone consultation", "Dasha check"],
    });
    await waitFor(() =>
      expect(screen.getByTestId("package-price-general-phone")).toHaveValue(275),
    );
  });

  it("disables save for a negative price", async () => {
    await renderLoaded();

    fireEvent.change(screen.getByTestId("package-price-general-phone"), {
      target: { value: "-1" },
    });

    expect(screen.getByTestId("package-save-general-phone")).toBeDisabled();
  });

  it("deletes only after the confirm click, then removes the row", async () => {
    await renderLoaded();
    mockedFetch.mockResolvedValueOnce({ ok: true, status: 204, json: async () => null });

    fireEvent.click(screen.getByTestId("package-delete-general-phone"));
    expect(mockedFetch).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId("package-delete-confirm-general-phone"));
    await waitFor(() =>
      expect(mockedFetch).toHaveBeenCalledWith(
        "/api/admin/consultation-packages/general-phone",
        { method: "DELETE" },
      ),
    );
    await waitFor(() =>
      expect(screen.queryByTestId("package-row-general-phone")).not.toBeInTheDocument(),
    );
    expect(screen.getByTestId("package-row-deep-dive")).toBeInTheDocument();
  });

  it("keeps the row and shows an error when delete fails", async () => {
    await renderLoaded();
    mockedFetch.mockResolvedValueOnce({ ok: false, status: 500, json: async () => null });

    fireEvent.click(screen.getByTestId("package-delete-general-phone"));
    fireEvent.click(screen.getByTestId("package-delete-confirm-general-phone"));

    expect(await screen.findByText("Failed to delete package. Please try again.")).toBeInTheDocument();
    expect(screen.getByTestId("package-row-general-phone")).toBeInTheDocument();
  });

  it("adds a card, splitting includes on newlines and dropping blanks", async () => {
    await renderLoaded();
    const created = makePkg({ id: "pkg-1234abcd", title: "Quick Chat", price_inr: 275, sort_order: 2 });
    mockedFetch.mockResolvedValueOnce(ok(created, 201));

    fireEvent.click(screen.getByTestId("package-add-toggle"));
    fireEvent.change(screen.getByTestId("package-new-title"), { target: { value: "Quick Chat" } });
    fireEvent.change(screen.getByTestId("package-new-price"), { target: { value: "275" } });
    fireEvent.change(screen.getByTestId("package-new-duration"), { target: { value: "10 min" } });
    fireEvent.change(screen.getByTestId("package-new-scope"), { target: { value: "One question" } });
    fireEvent.change(screen.getByTestId("package-new-summary"), { target: { value: "A short call." } });
    fireEvent.change(screen.getByTestId("package-new-includes"), {
      target: { value: "Call\n\n  \nNotes" },
    });
    fireEvent.click(screen.getByTestId("package-new-submit"));

    await waitFor(() =>
      expect(mockedFetch).toHaveBeenCalledWith(
        "/api/admin/consultation-packages",
        expect.objectContaining({ method: "POST" }),
      ),
    );
    expect(JSON.parse(mockedFetch.mock.calls[1][1].body)).toEqual({
      title: "Quick Chat",
      price_inr: 275,
      duration: "10 min",
      scope: "One question",
      summary: "A short call.",
      includes: ["Call", "Notes"],
    });
    expect(await screen.findByTestId("package-row-pkg-1234abcd")).toBeInTheDocument();
  });

  // Justification for replacing this batch's earlier fireEvent.submit
  // test: that dispatched the submit event directly, which passed even
  // when the form had no default submit button — exactly the hole the
  // gate review found (4 blocking fields + no type="submit" button means
  // Enter does nothing in real browsers). What is pinned now, honestly in
  // jsdom: (1) the Add button IS the form's submit button — the
  // implicit-submission precondition the spec requires for multi-field
  // forms; (2) activating that submit button fires the form's submit
  // event, which POSTs and renders the new row. What jsdom cannot prove:
  // jsdom 26 implements no implicit submission at all (Enter keydown on a
  // field never fires submit, even in the spec-allowed single-field case
  // — verified empirically), so the real-browser Enter path itself stays
  // a manual/Chromium check.
  it("makes the Add button the form's submit button, whose activation submits the form", async () => {
    await renderLoaded();
    const created = makePkg({ id: "pkg-enterkey", title: "Enter Key", price_inr: 150, sort_order: 2 });
    mockedFetch.mockResolvedValueOnce(ok(created, 201));

    fireEvent.click(screen.getByTestId("package-add-toggle"));
    fireEvent.change(screen.getByTestId("package-new-title"), { target: { value: "Enter Key" } });
    fireEvent.change(screen.getByTestId("package-new-price"), { target: { value: "150" } });
    fireEvent.change(screen.getByTestId("package-new-duration"), { target: { value: "10 min" } });
    fireEvent.change(screen.getByTestId("package-new-scope"), { target: { value: "One question" } });
    fireEvent.change(screen.getByTestId("package-new-summary"), { target: { value: "A short call." } });

    // The implicit-submission precondition: a default submit button exists.
    expect(screen.getByTestId("package-new-submit")).toHaveAttribute("type", "submit");

    // Activating the default button fires the form's submit event (the
    // same event implicit submission dispatches) — one POST, one new row.
    fireEvent.click(screen.getByTestId("package-new-submit"));

    await waitFor(() =>
      expect(mockedFetch).toHaveBeenCalledWith(
        "/api/admin/consultation-packages",
        expect.objectContaining({ method: "POST" }),
      ),
    );
    expect(await screen.findByTestId("package-row-pkg-enterkey")).toBeInTheDocument();
  });

  it("keeps the add button disabled until every required field is filled", async () => {
    await renderLoaded();
    fireEvent.click(screen.getByTestId("package-add-toggle"));

    expect(screen.getByTestId("package-new-submit")).toBeDisabled();
    fireEvent.change(screen.getByTestId("package-new-title"), { target: { value: "T" } });
    fireEvent.change(screen.getByTestId("package-new-price"), { target: { value: "10" } });
    fireEvent.change(screen.getByTestId("package-new-duration"), { target: { value: "D" } });
    fireEvent.change(screen.getByTestId("package-new-scope"), { target: { value: "S" } });
    expect(screen.getByTestId("package-new-submit")).toBeDisabled();
    fireEvent.change(screen.getByTestId("package-new-summary"), { target: { value: "Sum" } });
    expect(screen.getByTestId("package-new-submit")).toBeEnabled();
  });

  it("moves a card down by sending the swapped id order and shows the new order", async () => {
    await renderLoaded();
    mockedFetch.mockResolvedValueOnce(
      ok([
        makePkg({ id: "deep-dive", title: "Deep Dive", sort_order: 0 }),
        makePkg({ sort_order: 1 }),
      ]),
    );

    fireEvent.click(screen.getByTestId("package-move-down-general-phone"));

    await waitFor(() =>
      expect(mockedFetch).toHaveBeenCalledWith(
        "/api/admin/consultation-packages/order",
        expect.objectContaining({ method: "PUT" }),
      ),
    );
    expect(JSON.parse(mockedFetch.mock.calls[1][1].body)).toEqual({
      ids: ["deep-dive", "general-phone"],
    });
    await waitFor(() => {
      const rows = screen.getAllByTestId(/^package-row-/);
      expect(rows.map((row) => row.getAttribute("data-testid"))).toEqual([
        "package-row-deep-dive",
        "package-row-general-phone",
      ]);
    });
  });

  it("disables move-up on the first row and move-down on the last row", async () => {
    await renderLoaded();

    expect(screen.getByTestId("package-move-up-general-phone")).toBeDisabled();
    expect(screen.getByTestId("package-move-down-deep-dive")).toBeDisabled();
    expect(screen.getByTestId("package-move-down-general-phone")).toBeEnabled();
    const firstRow = screen.getByTestId("package-row-general-phone");
    expect(within(firstRow).getByTestId("package-move-up-general-phone")).toBeInTheDocument();
  });

  it("shows an empty message when every card has been deleted", async () => {
    mockedFetch.mockResolvedValueOnce(ok([]));
    render(<AdminConsultationPackagesPage />);

    expect(await screen.findByText(/No consultation packages yet/i)).toBeInTheDocument();
  });
});
