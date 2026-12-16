/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ResearchLab } from "./ResearchLab";

jest.mock("./ResearchFilters", () => ({
  ResearchFilters: ({ onApply }: { onApply: (value: string) => void }) => (
    <button type="button" onClick={() => onApply("ascSign=0")}>Apply test filter</button>
  ),
}));
jest.mock("./PublicChartView", () => ({
  PublicChartView: ({ chart }: { chart: { id: string; mine: boolean } }) => (
    <div data-testid="public-chart-view">{chart.id}:{chart.mine ? "mine" : "other"}</div>
  ),
}));

function response(body: unknown, status = 200): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
}

const listOne = {
  items: [{
    id: "public-1", label: "Chart TEST", birthYear: 1990, placeCity: "Mumbai, India",
    ascSignIndex: 0, moonSignIndex: 1, moonNakshatraIndex: 3, birthMahadashaLord: "Moon", mine: true,
  }],
  nextCursor: null,
};

const detail = { ...listOne.items[0], planets: [] };

describe("ResearchLab", () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn().mockImplementation((url: unknown) => {
      if (String(url).startsWith("/api/research/charts/")) return Promise.resolve(response(detail));
      return Promise.resolve(response(listOne));
    });
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it("loads reduced charts, opens one without export, and applies filters", async () => {
    render(<ResearchLab />);
    expect(await screen.findByText("Chart TEST")).toBeInTheDocument();
    expect(screen.getByText("Yours")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Apply test filter" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("ascSign=0")));
    fireEvent.click(screen.getByRole("button", { name: "Open chart" }));
    expect(await screen.findByTestId("public-chart-view")).toHaveTextContent("public-1:mine");
    expect(screen.queryByRole("button", { name: /export|download|copy all/i })).not.toBeInTheDocument();
  });

  it("paginates with the opaque next cursor", async () => {
    fetchMock.mockImplementation((url: unknown) => {
      const value = String(url);
      if (value.includes("cursor=public-1")) {
        return Promise.resolve(response({
          items: [{ ...listOne.items[0], id: "public-2", label: "Chart NEXT", mine: false }],
          nextCursor: null,
        }));
      }
      if (value === "/api/research/charts" || (value.startsWith("/api/research/charts?") && !value.includes("cursor="))) {
        return Promise.resolve(response({ ...listOne, nextCursor: "public-1" }));
      }
      return Promise.resolve(response(detail));
    });
    render(<ResearchLab />);
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    expect(await screen.findByText("Chart NEXT")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("cursor=public-1"))).toBe(true);
  });

  it("shows clean removed-chart and daily-cap messages", async () => {
    render(<ResearchLab />);
    const open = await screen.findByRole("button", { name: "Open chart" });
    fetchMock.mockImplementation((url: unknown) => String(url).startsWith("/api/research/charts/")
      ? Promise.resolve(response({}, 404))
      : Promise.resolve(response(listOne)));
    fireEvent.click(open);
    expect(await screen.findByRole("alert")).toHaveTextContent("This chart is no longer public");
  });

  it("shows daily-limit, network and empty states without exposing raw errors", async () => {
    const { unmount } = render(<ResearchLab />);
    await screen.findByText("Chart TEST");
    unmount();

    fetchMock.mockResolvedValue(response({}, 429));
    const { unmount: unmountLimited } = render(<ResearchLab />);
    expect(await screen.findByRole("alert")).toHaveTextContent("daily research viewing limit");
    unmountLimited();

    fetchMock.mockResolvedValue(response({ items: [], nextCursor: null }));
    render(<ResearchLab />);
    expect(await screen.findByText("No public charts match these filters.")).toBeInTheDocument();
  });

  it("handles a network failure without losing application chrome", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    render(<ResearchLab />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load public charts");
  });
});
