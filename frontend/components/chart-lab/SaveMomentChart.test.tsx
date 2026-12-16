/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SaveMomentChart } from "./SaveMomentChart";

jest.mock("next-auth/react", () => ({
  useSession: () => ({ status: "authenticated" }),
}));

const moment = {
  date: "2031-03-12",
  time: "06:30",
  placeLabel: "Mumbai, India",
  latitude: 19.076,
  longitude: 72.8777,
};

function renderSave(overrides: Partial<Parameters<typeof SaveMomentChart>[0]> = {}) {
  return render(<SaveMomentChart
    moment={moment}
    operationKey="test-operation-key"
    chartCount={2}
    maxFreeKundlis={5}
    showUpgrade
    {...overrides}
  />);
}

describe("SaveMomentChart", () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it("prefills an editable name and does not call the API before an explicit click", () => {
    renderSave();
    const input = screen.getByLabelText("Saved chart name");
    expect(input).toHaveValue("Moment: 12 Mar 2031, 06:30, Mumbai, India");
    fireEvent.change(input, { target: { value: "Future election" } });
    expect(input).toHaveValue("Future election");
    expect(screen.getByText("2 / 5 Free Charts Used")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the existing kundli body once across a double click", () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    renderSave();
    fireEvent.change(screen.getByLabelText("Saved chart name"), { target: { value: "Future election" } });
    const button = screen.getByRole("button", { name: "Save moment chart" });
    fireEvent.click(button);
    fireEvent.click(button);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("/api/kundli", expect.objectContaining({ method: "POST" }));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      name: "Future election",
      dateOfBirth: "2031-03-12",
      timeOfBirth: "06:30",
      placeOfBirth: "Mumbai, India",
      latitude: 19.076,
      longitude: 72.8777,
      operationKey: "test-operation-key",
    });
  });

  it("turns success into an Open saved chart link without another create action", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 201, json: async () => ({ id: "saved-1" }) });
    renderSave();
    fireEvent.click(screen.getByRole("button", { name: "Save moment chart" }));
    expect(await screen.findByRole("link", { name: "Open saved chart" })).toHaveAttribute(
      "href",
      "/dashboard/kundlis/saved-1",
    );
    expect(screen.queryByRole("button", { name: "Save moment chart" })).not.toBeInTheDocument();
  });

  it("shows the shared limit prompt on 403 and creates no success link", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ error: "kundli_limit_reached", limit: 5 }),
    });
    renderSave();
    fireEvent.click(screen.getByRole("button", { name: "Save moment chart" }));
    expect(await screen.findByTestId("kundli-limit-message")).toHaveTextContent("limit of 5 saved charts");
    expect(screen.getByRole("link", { name: "⭐ Upgrade to Premium" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open saved chart" })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("allows retry after a network failure", async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, status: 201, json: async () => { throw new Error("response lost"); } })
      .mockResolvedValueOnce({ ok: true, status: 201, json: async () => ({ id: "saved-retry" }) });
    renderSave();
    fireEvent.click(screen.getByRole("button", { name: "Save moment chart" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save");
    fireEvent.click(screen.getByRole("button", { name: "Save moment chart" }));
    expect(await screen.findByRole("link", { name: "Open saved chart" })).toHaveAttribute(
      "href",
      "/dashboard/kundlis/saved-retry",
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const operationKeys = fetchMock.mock.calls.map(([, options]) => JSON.parse(options.body).operationKey);
    expect(operationKeys).toEqual(["test-operation-key", "test-operation-key"]);
  });

  it("hides the free counter and optional upgrade link for Premium users", () => {
    renderSave({ maxFreeKundlis: null, showUpgrade: false });
    expect(screen.queryByText(/Free Charts Used/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Upgrade to Premium/ })).not.toBeInTheDocument();
  });
});
