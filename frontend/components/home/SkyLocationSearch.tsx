"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Input } from "@/components/ui/Input";
import {
  parseSkyPlaceSearchBody,
  type SkyPlace,
  type SkyPlaceSearchResponse,
} from "@/lib/local-sky-contract";
import { skyPlaceKey } from "@/lib/local-sky-present";
import { SkyErrorDetails, type SkyErrorFamily } from "./SkyErrorDetails";

interface SkyLocationSearchProps {
  selectedPlace: SkyPlace | null;
  onSelectPlace(place: SkyPlace): void;
}

const INPUT_ERROR = "Enter at least 2 characters and no more than 120, then try Find places again.";
const MALFORMED_ERROR = "The place-search response could not be read. Try Find places again.";
const GENERIC_ERROR = "Place search could not finish. Check your connection and try Find places again.";

function exactRecord(value: unknown, keys: readonly string[]): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const actualKeys = Object.keys(record);
  return actualKeys.length === keys.length && keys.every((key) => key in record) ? record : null;
}

function finiteCoordinate(value: unknown, minimum: number, maximum: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= minimum && value <= maximum;
}

/** Strict guard for the Next proxy's camelCase client DTO, not its upstream snake_case payload. */
function parseClientSearchResponse(value: unknown): SkyPlaceSearchResponse | null {
  const record = exactRecord(value, ["candidates"]);
  if (!record || !Array.isArray(record.candidates) || record.candidates.length > 5) return null;
  const candidates: SkyPlace[] = [];
  for (const candidate of record.candidates) {
    const parsed = exactRecord(candidate, ["label", "lat", "lng", "placeKind"]);
    if (!parsed) return null;
    const { label, lat, lng, placeKind } = parsed;
    if (
      typeof label !== "string" ||
      label.length === 0 ||
      label !== label.trim() ||
      Array.from(label).length > 300 ||
      !finiteCoordinate(lat, -90, 90) ||
      !finiteCoordinate(lng, -180, 180) ||
      (placeKind !== "locality" && placeKind !== "administrative-area" && placeKind !== "other")
    ) {
      return null;
    }
    candidates.push({ label, lat, lng, placeKind });
  }
  return { candidates };
}

function responseError(value: unknown, status: number): string {
  if (status === 429) return "Place search is busy right now. Wait a moment and try Find places again.";
  const record = exactRecord(value, ["error"]);
  if (record?.error === "place_provider_unavailable" || record?.error === "sky_upstream_unavailable") {
    return "The place provider is unavailable right now. Try Find places again.";
  }
  if (record?.error === "place_lookup_unavailable") {
    return "Place lookup is temporarily unavailable. Try Find places again.";
  }
  if (record?.error === "invalid_sky_upstream_response") return MALFORMED_ERROR;
  return GENERIC_ERROR;
}

function searchErrorFamily(error: string): SkyErrorFamily {
  if (error === MALFORMED_ERROR) return "place-malformed-response";
  if (error.startsWith("Place search is busy")) return "place-rate-limited";
  if (error.startsWith("The place provider is unavailable")) return "place-provider-unavailable";
  if (error.startsWith("Place lookup is temporarily unavailable")) return "place-lookup-unavailable";
  if (error.startsWith("Place search timed out")) return "place-timeout";
  return "place-request-failed";
}

export function SkyLocationSearch({ selectedPlace, onSelectPlace }: SkyLocationSearchProps) {
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const inputContainerRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);
  const sequenceRef = useRef(0);
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<SkyPlace[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    return () => {
      sequenceRef.current += 1;
      abortRef.current?.abort();
    };
  }, []);

  function editQuery(value: string) {
    sequenceRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    inFlightRef.current = false;
    setQuery(value);
    setCandidates([]);
    setPending(false);
    setError(null);
    setStatus("");
  }

  function choosePlace(place: SkyPlace) {
    onSelectPlace(place);
    setCandidates([]);
    setError(null);
    setStatus(`Selected ${place.label}.`);
    inputContainerRef.current?.querySelector("input")?.focus();
  }

  function handleCandidateKeys(event: KeyboardEvent<HTMLButtonElement>, place: SkyPlace) {
    if (event.key === "Escape") {
      event.preventDefault();
      setCandidates([]);
      setStatus("");
      inputContainerRef.current?.querySelector("input")?.focus();
    } else if (event.key === "Enter") {
      // jsdom does not implement a native button's browser-generated Enter click.
      event.preventDefault();
      choosePlace(place);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlightRef.current) return;
    const body = parseSkyPlaceSearchBody({ query });
    if (body === null) {
      setError(INPUT_ERROR);
      setStatus("");
      return;
    }

    const sequence = sequenceRef.current + 1;
    sequenceRef.current = sequence;
    inFlightRef.current = true;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setPending(true);
    setError(null);
    setCandidates([]);
    setStatus("Looking for places…");

    try {
      const response = await fetch("/api/sky/places/search", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
        signal: controller.signal,
      });
      let value: unknown;
      try {
        value = await response.json();
      } catch {
        if (sequence === sequenceRef.current) {
          setError(MALFORMED_ERROR);
          setStatus("");
          setPending(false);
        }
        return;
      }
      if (sequence !== sequenceRef.current) return;

      setStatus("");
      if (response.status === 200) {
        const parsed = parseClientSearchResponse(value);
        if (parsed === null) {
          setError(MALFORMED_ERROR);
        } else if (parsed.candidates.length === 0) {
          setStatus("No places matched this search. Try a broader city, state or country name.");
        } else {
          setCandidates(parsed.candidates);
          setStatus(`${parsed.candidates.length} places found. Choose a place to see its local physical sky.`);
        }
      } else {
        setError(responseError(value, response.status));
      }
      setPending(false);
    } catch (reason: unknown) {
      if (sequence !== sequenceRef.current) return;
      const name =
        typeof reason === "object" && reason !== null && "name" in reason ? reason.name : null;
      setError(
        name === "TimeoutError"
          ? "Place search timed out. Try Find places again."
          : GENERIC_ERROR,
      );
      setPending(false);
      setStatus("");
    } finally {
      if (sequence === sequenceRef.current) {
        inFlightRef.current = false;
        abortRef.current = null;
        setPending(false);
      }
    }
  }

  return (
    <div className="min-w-0 space-y-4">
      <form className="space-y-3" onSubmit={handleSubmit} noValidate>
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start">
          <div ref={inputContainerRef} className="min-w-0 flex-1 space-y-2">
            <Input
              id={inputId}
              label="City, state or country"
              name="sky-place-query"
              type="text"
              value={query}
              placeholder="Bengaluru, Karnataka"
              autoComplete="off"
              required
              error={error === INPUT_ERROR ? error : undefined}
              aria-invalid={error === INPUT_ERROR || undefined}
              aria-describedby={`${hintId}${error === INPUT_ERROR ? ` ${errorId}` : ""}`}
              aria-errormessage={error === INPUT_ERROR ? errorId : undefined}
              onChange={(event) => editQuery(event.target.value)}
              onBlur={() => {
                if (parseSkyPlaceSearchBody({ query }) === null) setError(INPUT_ERROR);
              }}
              onFocus={() => {
                if (error === INPUT_ERROR) setError(null);
              }}
              className="min-h-11 w-full focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            />
            <p id={hintId} className="max-w-prose text-xs text-foreground/70">
              Submitted place lookups use OpenStreetMap Nominatim. Enter 2–120 characters; searches run only when you choose Find places.
            </p>
            {error !== null && error !== INPUT_ERROR && (
              <div id={errorId} role="alert" className="space-y-2">
                <p className="text-sm leading-normal text-danger">{error} The global sky remains available.</p>
                <SkyErrorDetails family={searchErrorFamily(error)} route="/api/sky/places/search" />
              </div>
            )}
            {error === INPUT_ERROR && (
              <span id={errorId} role="alert" className="sr-only">
                {error}
              </span>
            )}
          </div>
          <button
            type="submit"
            aria-busy={pending || undefined}
            className="min-h-11 w-full shrink-0 rounded-xl border border-primary bg-surface px-4 text-sm font-semibold text-primary transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:mt-6 sm:w-auto"
          >
            {pending ? "Finding places…" : "Find places"}
          </button>
        </div>
      </form>

      <p role="status" aria-live="polite" aria-atomic="true" className="min-h-6 text-sm leading-normal text-foreground/75">
        {status}
      </p>

      {candidates.length > 0 && (
        <ul aria-label="Place candidates" className="divide-y divide-border rounded-md border border-border">
          {candidates.map((place, index) => (
            <li key={`${skyPlaceKey(place)}-${index}`}>
              <button
                type="button"
                className="lofi-target min-h-11 w-full break-words rounded-none border-0 bg-surface px-4 py-3 text-left text-sm leading-normal text-foreground hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                onClick={() => choosePlace(place)}
                onKeyDown={(event) => handleCandidateKeys(event, place)}
              >
                Use {place.label}
              </button>
            </li>
          ))}
        </ul>
      )}

      {selectedPlace !== null && (
        <p className="break-words rounded-md border border-border bg-surface-muted px-4 py-3 text-sm leading-normal text-foreground/80">
          Selected place: <span className="font-medium text-foreground">{selectedPlace.label}</span>
        </p>
      )}
    </div>
  );
}
