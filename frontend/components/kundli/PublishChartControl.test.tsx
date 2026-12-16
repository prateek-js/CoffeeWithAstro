/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CAPTION_TEXT, CONSENT_LABEL } from "@/lib/public-chart-caption";
import { PublishChartControl } from "./PublishChartControl";

describe("PublishChartControl", () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it("requires informed consent before an idempotent publish", async () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    render(<PublishChartControl kundliId="k1" isPublic={false} profile="ASTROLOGER" canPublish />);
    fireEvent.click(screen.getByRole("button", { name: "Make public for research" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(CAPTION_TEXT)).toBeInTheDocument();
    const checkbox = screen.getByRole("checkbox", { name: CONSENT_LABEL });
    expect(checkbox).not.toBeChecked();
    const confirm = screen.getByRole("button", { name: "Publish chart" });
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    expect(confirm).toBeDisabled();
    fireEvent.click(checkbox);
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    fireEvent.click(confirm);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("/api/kundli/k1/publish", expect.objectContaining({ method: "POST" }));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ consent: true, captionVersion: 1 });
  });

  it("closes the dialog and shows a Public badge only after successful publish", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ publicChartId: "p1", label: "Chart 1234" }) });
    render(<PublishChartControl kundliId="k1" isPublic={false} profile="ASTROLOGER" canPublish />);
    fireEvent.click(screen.getByRole("button", { name: "Make public for research" }));
    expect(screen.queryByText("Public")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Publish chart" }));
    await waitFor(() => expect(screen.getByText("Public")).toBeInTheDocument());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Make private" })).toBeInTheDocument();
  });

  it("revokes with DELETE and can be offered again when the owner is an astrologer", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 204, json: async () => ({}) });
    render(<PublishChartControl kundliId="k1" isPublic profile="ASTROLOGER" canPublish />);
    fireEvent.click(screen.getByRole("button", { name: "Make private" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Make public for research" })).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith("/api/kundli/k1/publish", { method: "DELETE" });
    expect(screen.queryByText("Public")).not.toBeInTheDocument();
  });

  it("always lets a GENERAL owner revoke, but offers no new publish action afterwards", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 204 });
    render(<PublishChartControl kundliId="k1" isPublic profile="GENERAL" canPublish={false} />);
    expect(screen.queryByRole("button", { name: "Make public for research" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Make private" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Make private" })).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Make public for research" })).not.toBeInTheDocument();
  });

  it("hides new publication when Research Lab is not launched", () => {
    const { container } = render(<PublishChartControl kundliId="k1" isPublic={false} profile="ASTROLOGER" canPublish={false} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("traps Tab, closes on Escape and restores focus to the publish trigger", async () => {
    render(<PublishChartControl kundliId="k1" isPublic={false} profile="ASTROLOGER" canPublish />);
    const trigger = screen.getByRole("button", { name: "Make public for research" });
    fireEvent.click(trigger);
    const checkbox = screen.getByRole("checkbox");
    fireEvent.click(checkbox);
    const publish = screen.getByRole("button", { name: "Publish chart" });
    publish.focus();
    expect(publish).toHaveFocus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(checkbox).toHaveFocus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(publish).toHaveFocus();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("keeps private state and the dialog open with an error when publish fails", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 422, json: async () => ({ error: "city_resolution_failed" }) });
    render(<PublishChartControl kundliId="k1" isPublic={false} profile="ASTROLOGER" canPublish />);
    fireEvent.click(screen.getByRole("button", { name: "Make public for research" }));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Publish chart" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be published");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.queryByText("Public")).not.toBeInTheDocument();
  });
});
