/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { PracticeTab } from "./PracticeTab";

const FIRST_EXAMPLE = "Aries ascendant, Moon in 2nd house, Rahu in 4th house";
const SECOND_EXAMPLE = "Leo lagna. Sun and Mercury in 10th. Saturn in Libra, retrograde";

describe("PracticeTab", () => {
  const writeText = jest.fn<Promise<void>, [string]>();
  const fetchSpy = jest.fn();

  beforeEach(() => {
    jest.useFakeTimers();
    writeText.mockReset().mockResolvedValue(undefined);
    fetchSpy.mockClear();
    Object.assign(navigator, { clipboard: { writeText } });
    Object.assign(globalThis, { fetch: fetchSpy });
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  function advance(milliseconds = 250) {
    act(() => {
      jest.advanceTimersByTime(milliseconds);
    });
  }

  async function flushClipboard() {
    await act(async () => {
      await Promise.resolve();
    });
  }

  it("debounces the chart, shows understood placements, and never calls fetch", () => {
    render(<PracticeTab profile="ASTROLOGER" initialText={FIRST_EXAMPLE} />);
    const input = screen.getByRole("textbox", { name: /Describe the chart/i });
    expect(input).toHaveValue(FIRST_EXAMPLE);
    advance(249);
    expect(screen.queryByText("Moon · Taurus · house 2")).not.toBeInTheDocument();
    advance(1);

    expect(screen.getByText("Moon · Taurus · house 2")).toBeInTheDocument();
    expect(screen.getByText("Rahu · Cancer · house 4")).toBeInTheDocument();
    expect(screen.getByTestId("chart-lab-result")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Save/ })).not.toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("quotes unknown text and asks for an ascendant without guessing", () => {
    render(<PracticeTab profile="GENERAL" initialText="Moon in the garden, Saturn in 5th house" />);
    advance();
    expect(screen.getAllByRole("alert").some((element) => element.textContent?.includes("garden"))).toBe(true);
    expect(screen.getByText("Tell me the ascendant (for example 'Aries ascendant')")).toBeInTheDocument();
    expect(screen.queryByText(/Saturn.*Cancer/)).not.toBeInTheDocument();
  });

  it("does not render a coherent chart when modifiers conflict", () => {
    render(<PracticeTab profile="ASTROLOGER" initialText="Moon 15 degrees Aries in Rohini" />);
    advance();
    expect(screen.getAllByRole("alert").some((element) => element.textContent?.includes("Rohini"))).toBe(true);
    expect(screen.queryByTestId("chart-lab-result")).not.toBeInTheDocument();
  });

  it("fills from the button without moving typed placements", () => {
    render(<PracticeTab profile="ASTROLOGER" initialText="Sagittarius ascendant, Sun in Aries" />);
    advance();
    expect(screen.getByText(/Not placed yet:/)).toHaveTextContent("Moon");
    fireEvent.click(screen.getByRole("button", { name: "Fill the rest" }));
    expect(screen.queryByText(/Not placed yet:/)).not.toBeInTheDocument();
    expect(screen.getByRole("table")).toHaveTextContent("Sun");
    expect(screen.getByRole("table")).toHaveTextContent("Aries");
    expect(screen.getByRole("table")).toHaveTextContent("Rahu");
    expect(screen.getByRole("table")).toHaveTextContent("Ketu");
  });

  it("honors fill the rest typed as text and shows the Moon dasha hint", () => {
    const { rerender } = render(<PracticeTab profile="GENERAL" initialText="Aries ascendant, Moon in 2nd house" />);
    advance();
    expect(screen.getByText("Add the Moon's nakshatra (for example 'Moon in Rohini') to see the dasha")).toBeInTheDocument();

    rerender(<PracticeTab profile="GENERAL" />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Aries ascendant, Moon in Rohini, fill the rest" } });
    advance();
    expect(screen.queryByText(/Not placed yet:/)).not.toBeInTheDocument();
    expect(screen.getByText(/Starting Mahadasha:/)).toHaveTextContent("Moon");
    expect(screen.getByText(/approximate/i)).toBeInTheDocument();
  });

  it("fills the textarea from clickable examples", () => {
    render(<PracticeTab profile="ASTROLOGER" />);
    const input = screen.getByRole("textbox");
    fireEvent.click(screen.getByRole("button", { name: SECOND_EXAMPLE }));
    expect(input).toHaveValue(SECOND_EXAMPLE);
    advance();
    expect(screen.getByTestId("chart-lab-result")).toBeInTheDocument();
  });

  it("copies the sentence and a round-trippable practice link", async () => {
    const text = "Moon in Taurus & Jupiter in Cancer 😀 मंगल";
    render(<PracticeTab profile="ASTROLOGER" initialText={text} />);
    advance();
    fireEvent.click(screen.getByRole("button", { name: "Copy text" }));
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    await flushClipboard();

    expect(writeText).toHaveBeenNthCalledWith(1, text);
    const url = new URL(writeText.mock.calls[1][0]);
    expect(url.pathname).toBe("/dashboard/chart-lab");
    expect(url.searchParams.get("practice")).toBe(text);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("allows a 500-character link but refuses 501 with a visible message", async () => {
    const { rerender } = render(<PracticeTab profile="ASTROLOGER" initialText={"x".repeat(500)} />);
    advance();
    const copy = screen.getByRole("button", { name: "Copy link" });
    expect(copy).toBeEnabled();
    fireEvent.click(copy);
    await flushClipboard();
    expect(new URL(writeText.mock.calls.at(-1)![0]).searchParams.get("practice")).toHaveLength(500);

    rerender(<PracticeTab profile="ASTROLOGER" initialText={"x".repeat(501)} />);
    advance();
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    expect(screen.getByRole("status")).toHaveTextContent("maximum 500 characters");
  });
});
