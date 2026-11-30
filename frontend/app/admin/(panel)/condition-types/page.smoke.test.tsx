/**
 * @jest-environment jsdom
 */
/**
 * Smoke test pinning the current behaviour of the admin condition-types
 * page before the admin UI cleanup. Asserts on test ids, ARIA roles and
 * the page title only, so a restyle that keeps behaviour must keep it green.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import type { ConditionType } from "@/types/rule-builder";

import AdminConditionTypesPage from "./page";

const CONDITION_TYPES: ConditionType[] = [
  {
    id: "ct-1",
    name: "Planet In House",
    slug: "planet-in-house",
    param_schema: { planet: "string", house: "number" },
    created_at: "2026-01-01T00:00:00Z",
    created_by: "admin-1",
  },
  {
    id: "ct-2",
    name: "Sign Of Planet",
    slug: "sign-of-planet",
    param_schema: {},
    created_at: "2026-01-01T00:00:00Z",
    created_by: "admin-1",
  },
];

describe("AdminConditionTypesPage smoke", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn();
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("renders the title", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => CONDITION_TYPES });

    render(<AdminConditionTypesPage />);

    expect(screen.getByRole("heading", { name: "Condition Types" })).toBeInTheDocument();
    expect(await screen.findByText("Planet In House")).toBeInTheDocument();
  });

  it("renders the fixture list from the admin endpoint", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => CONDITION_TYPES });

    render(<AdminConditionTypesPage />);

    const list = await screen.findByTestId("condition-types-list");
    await waitFor(() => expect(within(list).getAllByRole("listitem")).toHaveLength(2));
    expect(within(list).getByText("Planet In House")).toBeInTheDocument();
    expect(within(list).getByText("sign-of-planet")).toBeInTheDocument();
    expect(mockedFetch).toHaveBeenCalledWith("/api/admin/condition-types");
  });

  it("shows the loading state while the request is pending", () => {
    mockedFetch.mockReturnValue(new Promise(() => {}));

    render(<AdminConditionTypesPage />);

    expect(screen.getByText("Loading...")).toBeInTheDocument();
  });

  it("shows an empty state when there are no condition types", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => [] });

    render(<AdminConditionTypesPage />);

    expect(await screen.findByText("No condition types yet.")).toBeInTheDocument();
  });

  it("shows the error state when the load responds with a failure", async () => {
    mockedFetch.mockResolvedValue({ ok: false });

    render(<AdminConditionTypesPage />);

    expect(await screen.findByText("Failed to load condition types.")).toBeInTheDocument();
    expect(screen.queryByText("No condition types yet.")).not.toBeInTheDocument();
  });

  it("shows the error state when the load request rejects", async () => {
    mockedFetch.mockRejectedValue(new Error("network down"));

    render(<AdminConditionTypesPage />);

    expect(await screen.findByText("Failed to load condition types.")).toBeInTheDocument();
  });

  it("opens the add form and POSTs a new condition type", async () => {
    mockedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            id: "ct-3",
            name: "Aspect Between",
            slug: "aspect-between",
            param_schema: {},
            created_at: "2026-01-02T00:00:00Z",
            created_by: "admin-1",
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => CONDITION_TYPES });
    });

    render(<AdminConditionTypesPage />);

    expect(screen.queryByTestId("condition-type-form")).not.toBeInTheDocument();
    fireEvent.click(await screen.findByTestId("add-condition-type-button"));

    expect(screen.getByTestId("condition-type-form")).toBeInTheDocument();
    expect(screen.queryByTestId("add-condition-type-button")).not.toBeInTheDocument();
    expect(screen.getByTestId("condition-type-submit")).toBeDisabled();

    fireEvent.change(screen.getByTestId("condition-type-name-input"), {
      target: { value: "Aspect Between" },
    });
    await waitFor(() => expect(screen.getByTestId("condition-type-submit")).toBeEnabled());
    fireEvent.click(screen.getByTestId("condition-type-submit"));

    await waitFor(() =>
      expect(screen.queryByTestId("condition-type-form")).not.toBeInTheDocument(),
    );
    expect(
      within(screen.getByTestId("condition-types-list")).getByText("Aspect Between"),
    ).toBeInTheDocument();
    expect(mockedFetch).toHaveBeenCalledWith(
      "/api/admin/condition-types",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          name: "Aspect Between",
          slug: "aspect-between",
          param_schema: {},
        }),
      }),
    );
  });

  it("shows a creation error and keeps the form open when the POST fails", async () => {
    mockedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") return Promise.resolve({ ok: false });
      return Promise.resolve({ ok: true, json: async () => CONDITION_TYPES });
    });

    render(<AdminConditionTypesPage />);

    fireEvent.click(await screen.findByTestId("add-condition-type-button"));
    fireEvent.change(screen.getByTestId("condition-type-name-input"), {
      target: { value: "Broken" },
    });
    await waitFor(() => expect(screen.getByTestId("condition-type-submit")).toBeEnabled());
    fireEvent.click(screen.getByTestId("condition-type-submit"));

    expect(
      await screen.findByText("Failed to create condition type. Please try again."),
    ).toBeInTheDocument();
    expect(screen.getByTestId("condition-type-form")).toBeInTheDocument();
  });
});
