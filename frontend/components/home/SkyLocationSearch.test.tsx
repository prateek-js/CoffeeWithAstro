/** @jest-environment jsdom */

import "@testing-library/jest-dom";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { SkyPlace, SkyPlaceSearchResponse } from "@/lib/local-sky-contract";
import { SkyLocationSearch } from "@/components/home/SkyLocationSearch";

const BENGALURU: SkyPlace = {
  label: "Bengaluru, Karnataka, India",
  lat: 12.9715987,
  lng: 77.5945667,
  placeKind: "locality",
};

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function results(candidates: SkyPlace[]): SkyPlaceSearchResponse {
  return { candidates };
}

function input() {
  return screen.getByRole("textbox", { name: "City, state or country" });
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: /^find places$/i }));
}

describe("SkyLocationSearch", () => {
  const fetchMock = jest.fn();
  const onSelectPlace = jest.fn();
  const writeText = jest.fn();
  const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");

  beforeEach(() => {
    fetchMock.mockReset();
    onSelectPlace.mockReset();
    writeText.mockReset();
    writeText.mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterAll(() => {
    if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
    else Reflect.deleteProperty(navigator, "clipboard");
  });

  it("has a persistent label, format hint, provider disclosure, and explicit submit only", () => {
    render(<SkyLocationSearch selectedPlace={null} onSelectPlace={onSelectPlace} />);
    expect(input()).toHaveAttribute("placeholder", "Bengaluru, Karnataka");
    expect(input()).toHaveAccessibleDescription(/OpenStreetMap Nominatim/i);
    expect(screen.getByRole("button", { name: /^find places$/i })).toHaveAttribute("type", "submit");

    fireEvent.change(input(), { target: { value: "Bengaluru" } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["", "   ", "x"])("does not call the network for invalid query %p", (query) => {
    render(<SkyLocationSearch selectedPlace={BENGALURU} onSelectPlace={onSelectPlace} />);
    fireEvent.change(input(), { target: { value: query } });
    submit();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/enter at least 2 characters/i);
    expect(screen.queryByRole("button", { name: "Copy error details" })).not.toBeInTheDocument();
    expect(screen.getByText(/Bengaluru, Karnataka, India/i)).toBeInTheDocument();
    expect(onSelectPlace).not.toHaveBeenCalled();
  });

  it("validates on blur and clears input-related errors immediately on edit", () => {
    render(<SkyLocationSearch selectedPlace={null} onSelectPlace={onSelectPlace} />);
    fireEvent.change(input(), { target: { value: "x" } });
    fireEvent.blur(input());
    expect(screen.getByRole("alert")).toHaveTextContent(/at least 2 characters/i);
    expect(input()).toHaveAttribute("aria-invalid", "true");
    fireEvent.change(input(), { target: { value: "London" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(input()).not.toHaveAttribute("aria-invalid");
  });

  it("reports pending progress and guards duplicate submissions while a request is active", async () => {
    const pending = deferred<Response>();
    fetchMock.mockReturnValue(pending.promise);
    render(<SkyLocationSearch selectedPlace={null} onSelectPlace={onSelectPlace} />);
    fireEvent.change(input(), { target: { value: "Bengaluru" } });
    submit();
    fireEvent.submit(input().closest("form") as HTMLFormElement);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: /finding places/i })).toBeEnabled();
    expect(screen.getByRole("button", { name: /finding places/i })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status")).toHaveTextContent(/looking for places/i);

    await act(async () => pending.resolve(jsonResponse(results([]))));
    expect(await screen.findByText(/no places matched/i)).toBeInTheDocument();
  });

  it("sends the accepted original text unchanged, including a leading FEFF", async () => {
    fetchMock.mockResolvedValue(jsonResponse(results([])));
    render(<SkyLocationSearch selectedPlace={null} onSelectPlace={onSelectPlace} />);
    const original = "\uFEFFBengaluru";
    fireEvent.change(input(), { target: { value: original } });
    submit();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/sky/places/search");
    expect(options.method).toBe("POST");
    expect(JSON.parse(String(options.body))).toEqual({ query: original });
    expect(input()).toHaveValue(original);
  });

  it("renders up to five selectable candidates without collisions from duplicate labels", async () => {
    const candidates = Array.from({ length: 5 }, (_, index) => ({
      label: index < 2 ? "Springfield" : `Place ${index}`,
      lat: 30 + index,
      lng: -90 - index,
      placeKind: "locality",
    })) as SkyPlace[];
    fetchMock.mockResolvedValue(jsonResponse(results(candidates)));
    render(<SkyLocationSearch selectedPlace={null} onSelectPlace={onSelectPlace} />);
    fireEvent.change(input(), { target: { value: "Springfield" } });
    submit();

    const choices = await screen.findAllByRole("button", { name: /^use /i });
    expect(choices).toHaveLength(5);
    fireEvent.click(choices[1]);
    expect(onSelectPlace).toHaveBeenCalledWith(candidates[1]);
    expect(screen.queryByRole("button", { name: /^use /i })).not.toBeInTheDocument();
  });

  it("announces zero results without disguising provider or rate failures as empty results", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(results([])));
    const { unmount } = render(<SkyLocationSearch selectedPlace={null} onSelectPlace={onSelectPlace} />);
    fireEvent.change(input(), { target: { value: "Nowhere" } });
    submit();
    expect(await screen.findByText(/no places matched.*try a broader/i)).toBeInTheDocument();
    unmount();

    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "place_provider_unavailable" }, 502));
    render(<SkyLocationSearch selectedPlace={null} onSelectPlace={onSelectPlace} />);
    fireEvent.change(input(), { target: { value: "Nowhere" } });
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(/provider.*unavailable.*try find places again/i);
    expect(screen.getByRole("status", { name: "" })).not.toHaveTextContent(/looking for places/i);
    expect(screen.queryByText(/no places matched/i)).not.toBeInTheDocument();
  });

  it.each([
    [{ error: "public_sky_rate_limited" }, 429, /busy.*wait a moment/i],
    [{ error: "provider_busy" }, 429, /busy.*wait a moment/i],
    [{ error: "place_lookup_unavailable" }, 503, /lookup.*temporarily unavailable/i],
    [{ error: "place_provider_unavailable" }, 502, /provider.*unavailable/i],
    [{ error: "sky_upstream_unavailable" }, 502, /provider.*unavailable/i],
    [{ error: "invalid_sky_upstream_response" }, 502, /response could not be read/i],
    [{ error: "unexpected_private_code" }, 502, /search could not finish/i],
    [{ candidates: [{ label: "unsafe", lat: 200, lng: 0, place_kind: "locality" }] }, 200, /response could not be read/i],
    [{ candidates: [{ label: "wrong DTO", latitude: 1, longitude: 2, placeKind: "locality" }] }, 200, /response could not be read/i],
  ])("handles bounded error or malformed payload %j distinctly", async (body, status, message) => {
    fetchMock.mockResolvedValue(jsonResponse(body, status));
    render(<SkyLocationSearch selectedPlace={null} onSelectPlace={onSelectPlace} />);
    fireEvent.change(input(), { target: { value: "London" } });
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
  });

  it("guards two same-frame native submissions before React can commit pending text", () => {
    const pending = deferred<Response>();
    fetchMock.mockReturnValue(pending.promise);
    render(<SkyLocationSearch selectedPlace={null} onSelectPlace={onSelectPlace} />);
    fireEvent.change(input(), { target: { value: "Bengaluru" } });
    const button = screen.getByRole("button", { name: "Find places" });

    act(() => {
      fireEvent.click(button);
      fireEvent.click(button);
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute("aria-busy", "true");
  });

  it("dies safely on malformed JSON, network failure, and timeout with recoverable copy", async () => {
    const malformed = { ok: true, status: 200, json: async () => { throw new Error("bad JSON"); } } as unknown as Response;
    fetchMock.mockResolvedValueOnce(malformed);
    render(<SkyLocationSearch selectedPlace={null} onSelectPlace={onSelectPlace} />);
    fireEvent.change(input(), { target: { value: "London" } });
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(/response could not be read/i);

    fetchMock.mockRejectedValueOnce(new Error("offline"));
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(/check your connection.*try find places again/i);

    fetchMock.mockRejectedValueOnce(new DOMException("deadline", "TimeoutError"));
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(/timed out.*try find places again/i);
  });

  it("copies only bounded normalized support details without exposing search or upstream data", async () => {
    const syntheticQuery = "Sensitive search 12.9715987 77.5945667 raw-provider-payload";
    fetchMock.mockResolvedValue(jsonResponse({ error: "place_provider_unavailable" }, 502));
    render(<SkyLocationSearch selectedPlace={BENGALURU} onSelectPlace={onSelectPlace} />);
    fireEvent.change(input(), { target: { value: syntheticQuery } });
    submit();
    const copy = await screen.findByRole("button", { name: "Copy error details" });
    copy.focus();
    fireEvent.click(copy);

    expect(await screen.findByRole("button", { name: "Copied error details" })).toHaveFocus();
    expect(writeText).toHaveBeenCalledTimes(1);
    const details = writeText.mock.calls[0][0] as string;
    expect(details).toContain("Error family: place-provider-unavailable");
    expect(details).toContain("Public route: /api/sky/places/search");
    expect(details).toContain("The place provider is unavailable right now. Try Find places again.");
    expect(details).toMatch(/Displayed at: \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/);
    expect(details).toContain("not a server trace ID");
    for (const sensitive of [syntheticQuery, "raw-provider-payload", "Bengaluru", "12.9715987", "77.5945667"]) {
      expect(details).not.toContain(sensitive);
    }
  });

  it("offers selectable bounded details without a false success claim when Clipboard rejects", async () => {
    writeText.mockRejectedValue(new DOMException("Permission denied", "NotAllowedError"));
    fetchMock.mockResolvedValue(jsonResponse({ error: "place_provider_unavailable" }, 502));
    render(<SkyLocationSearch selectedPlace={BENGALURU} onSelectPlace={onSelectPlace} />);
    fireEvent.change(input(), { target: { value: "Private London search" } });
    submit();
    const copy = await screen.findByRole("button", { name: "Copy error details" });
    copy.focus();
    fireEvent.click(copy);

    expect(await screen.findByText(/could not copy automatically.*select and copy/i)).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Copy result" })).toHaveTextContent(/could not copy.*select and copy/i);
    expect(screen.queryByRole("button", { name: "Copied error details" })).not.toBeInTheDocument();
    expect(copy).toHaveFocus();
    const fallback = screen.getByRole("textbox", { name: "Error details for manual copying" });
    expect(fallback).toHaveAttribute("readonly");
    expect((fallback as HTMLTextAreaElement).value).toContain("not a server trace ID");
    expect((fallback as HTMLTextAreaElement).value).not.toContain("Private London search");
    expect((fallback as HTMLTextAreaElement).value).not.toContain("Bengaluru");
  });

  it("provides the same manual-copy recovery when Clipboard is absent", async () => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    fetchMock.mockResolvedValue(jsonResponse({ error: "place_provider_unavailable" }, 502));
    render(<SkyLocationSearch selectedPlace={BENGALURU} onSelectPlace={onSelectPlace} />);
    fireEvent.change(input(), { target: { value: "Private London search" } });
    submit();
    fireEvent.click(await screen.findByRole("button", { name: "Copy error details" }));

    const fallback = await screen.findByRole("textbox", { name: "Error details for manual copying" });
    expect((fallback as HTMLTextAreaElement).value).toContain("Error family: place-provider-unavailable");
    expect(screen.queryByRole("button", { name: "Copied error details" })).not.toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Copy result" })).toHaveTextContent(/could not copy.*select and copy/i);
  });

  it("can retry after a provider failure without changing the preserved query", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ error: "place_provider_unavailable" }, 502))
      .mockResolvedValueOnce(jsonResponse(results([BENGALURU])));
    render(<SkyLocationSearch selectedPlace={null} onSelectPlace={onSelectPlace} />);
    fireEvent.change(input(), { target: { value: "Bengaluru" } });
    submit();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    submit();
    expect(await screen.findByRole("button", { name: `Use ${BENGALURU.label}` })).toBeInTheDocument();
    expect(JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body))).toEqual({ query: "Bengaluru" });
  });

  it("ignores stale success and failure after the query has been edited and resubmitted", async () => {
    const first = deferred<Response>();
    const second = deferred<Response>();
    fetchMock.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    render(<SkyLocationSearch selectedPlace={null} onSelectPlace={onSelectPlace} />);
    fireEvent.change(input(), { target: { value: "London" } });
    submit();
    fireEvent.change(input(), { target: { value: "Paris" } });
    submit();

    await act(async () => second.resolve(jsonResponse(results([{ ...BENGALURU, label: "Paris, France" }]))));
    expect(await screen.findByRole("button", { name: "Use Paris, France" })).toBeInTheDocument();
    await act(async () => first.resolve(jsonResponse(results([{ ...BENGALURU, label: "London, UK" }]))));
    expect(screen.queryByRole("button", { name: "Use London, UK" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use Paris, France" })).toBeInTheDocument();

    fireEvent.change(input(), { target: { value: "Berlin" } });
    const third = deferred<Response>();
    const fourth = deferred<Response>();
    fetchMock.mockReturnValueOnce(third.promise).mockReturnValueOnce(fourth.promise);
    submit();
    fireEvent.change(input(), { target: { value: "Madrid" } });
    submit();
    await act(async () => fourth.resolve(jsonResponse(results([{ ...BENGALURU, label: "Madrid, Spain" }]))));
    await act(async () => third.reject(new Error("late failure")));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use Madrid, Spain" })).toBeInTheDocument();
  });

  it("supports candidate keyboard activation and Escape restores focus to the input", async () => {
    fetchMock.mockResolvedValue(jsonResponse(results([BENGALURU])));
    render(<SkyLocationSearch selectedPlace={null} onSelectPlace={onSelectPlace} />);
    fireEvent.change(input(), { target: { value: "Bengaluru" } });
    submit();
    const choice = await screen.findByRole("button", { name: `Use ${BENGALURU.label}` });
    choice.focus();
    expect(choice).toHaveFocus();
    fireEvent.keyDown(choice, { key: "Enter" });
    expect(onSelectPlace).toHaveBeenCalledWith(BENGALURU);
    expect(input()).toHaveFocus();

    submit();
    const nextChoice = await screen.findByRole("button", { name: `Use ${BENGALURU.label}` });
    nextChoice.focus();
    fireEvent.keyDown(nextChoice, { key: "Escape" });
    expect(input()).toHaveFocus();
    expect(screen.queryByRole("button", { name: `Use ${BENGALURU.label}` })).not.toBeInTheDocument();
  });

  it("keeps the selected place stable through blur and failed searches until a valid selection", async () => {
    fetchMock.mockResolvedValue(jsonResponse(results([BENGALURU])));
    const { rerender } = render(
      <SkyLocationSearch selectedPlace={{ ...BENGALURU, label: "Existing place" }} onSelectPlace={onSelectPlace} />,
    );
    fireEvent.change(input(), { target: { value: "Bengaluru" } });
    submit();
    const choice = await screen.findByRole("button", { name: `Use ${BENGALURU.label}` });
    fireEvent.blur(input());
    fireEvent.click(choice);
    expect(onSelectPlace).toHaveBeenCalledTimes(1);
    rerender(<SkyLocationSearch selectedPlace={BENGALURU} onSelectPlace={onSelectPlace} />);
    expect(screen.getAllByText(BENGALURU.label).length).toBeGreaterThan(0);
  });
});
