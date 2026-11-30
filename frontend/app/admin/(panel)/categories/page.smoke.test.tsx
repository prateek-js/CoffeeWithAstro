/**
 * @jest-environment jsdom
 */
/**
 * Smoke test pinning the current behaviour of the admin categories page
 * before the admin UI cleanup. Asserts on test ids, ARIA roles and the
 * page title only, so a restyle that keeps behaviour must keep it green.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import type { CategoryWithSlug } from "@/types/rule-builder";

import AdminCategoriesPage from "./page";

const CATEGORIES: CategoryWithSlug[] = [
  { id: "cat-1", name: "Career", slug: "career" },
  { id: "cat-2", name: "Health", slug: "health" },
];

describe("AdminCategoriesPage smoke", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn();
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("renders the title", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => CATEGORIES });

    render(<AdminCategoriesPage />);

    expect(screen.getByRole("heading", { name: "Categories" })).toBeInTheDocument();
    expect(await screen.findByText("Career")).toBeInTheDocument();
  });

  it("renders the fixture list from the admin endpoint", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => CATEGORIES });

    render(<AdminCategoriesPage />);

    const list = await screen.findByTestId("categories-list");
    await waitFor(() => expect(within(list).getAllByRole("listitem")).toHaveLength(2));
    expect(within(list).getByText("Career")).toBeInTheDocument();
    expect(within(list).getByText("health")).toBeInTheDocument();
    expect(mockedFetch).toHaveBeenCalledWith("/api/admin/categories");
  });

  it("shows the loading state while the request is pending", () => {
    mockedFetch.mockReturnValue(new Promise(() => {}));

    render(<AdminCategoriesPage />);

    expect(screen.getByText("Loading...")).toBeInTheDocument();
    expect(within(screen.getByTestId("categories-list")).queryAllByRole("listitem")).toHaveLength(0);
  });

  it("shows an empty state when there are no categories", async () => {
    mockedFetch.mockResolvedValue({ ok: true, json: async () => [] });

    render(<AdminCategoriesPage />);

    expect(await screen.findByText("No categories yet.")).toBeInTheDocument();
  });

  it("shows the error state when the load responds with a failure", async () => {
    mockedFetch.mockResolvedValue({ ok: false });

    render(<AdminCategoriesPage />);

    expect(await screen.findByText("Failed to load categories.")).toBeInTheDocument();
    expect(screen.queryByText("No categories yet.")).not.toBeInTheDocument();
  });

  it("shows the error state when the load request rejects", async () => {
    mockedFetch.mockRejectedValue(new Error("network down"));

    render(<AdminCategoriesPage />);

    expect(await screen.findByText("Failed to load categories.")).toBeInTheDocument();
  });

  it("opens the add form, keeps submit disabled until named, and POSTs a new category", async () => {
    mockedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ id: "cat-3", name: "Love Life", slug: "love-life" }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => CATEGORIES });
    });

    render(<AdminCategoriesPage />);

    expect(screen.queryByTestId("category-form")).not.toBeInTheDocument();
    fireEvent.click(await screen.findByTestId("add-category-button"));

    expect(screen.getByTestId("category-form")).toBeInTheDocument();
    expect(screen.queryByTestId("add-category-button")).not.toBeInTheDocument();
    expect(screen.getByTestId("category-submit")).toBeDisabled();

    fireEvent.change(screen.getByTestId("category-name-input"), {
      target: { value: "Love Life" },
    });
    expect(screen.getByTestId("category-submit")).toBeEnabled();
    fireEvent.click(screen.getByTestId("category-submit"));

    await waitFor(() => expect(screen.queryByTestId("category-form")).not.toBeInTheDocument());
    expect(
      within(screen.getByTestId("categories-list")).getByText("Love Life"),
    ).toBeInTheDocument();
    expect(mockedFetch).toHaveBeenCalledWith(
      "/api/admin/categories",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ name: "Love Life", slug: "love-life" }),
      }),
    );
  });

  it("keeps the form open and shows an error when creation fails", async () => {
    mockedFetch.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") return Promise.resolve({ ok: false });
      return Promise.resolve({ ok: true, json: async () => CATEGORIES });
    });

    render(<AdminCategoriesPage />);

    fireEvent.click(await screen.findByTestId("add-category-button"));
    fireEvent.change(screen.getByTestId("category-name-input"), { target: { value: "Wealth" } });
    fireEvent.click(screen.getByTestId("category-submit"));

    expect(
      await screen.findByText("Failed to create category. Please try again."),
    ).toBeInTheDocument();
    expect(screen.getByTestId("category-form")).toBeInTheDocument();
  });
});
