"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";

interface PlaceSuggestion {
  label: string;
  lat: number;
  lng: number;
}

interface LocationAutocompleteProps {
  id: string;
  value: string;
  onChange: (value: string, coordinates?: { lat: number; lng: number }) => void;
  hasError?: boolean;
  onBlur?: () => void;
  onFocus?: () => void;
  required?: boolean;
}

/**
 * Debounced location autocomplete for the kundli form's place-of-birth
 * field.
 *
 * Types into the input fetch `/api/places` (debounced 300 ms, min 2 chars);
 * selecting a suggestion calls `onChange` with both the display label and
 * its exact coordinates. Coordinates flow through the form so the submit
 * payload can pin the picked place server-side (POST/PATCH accept optional
 * latitude/longitude) — otherwise the server re-geocodes the free-text
 * label, which can land on a different result than the one the user chose.
 *
 * Free-text entry without picking a suggestion remains valid: submit then
 * falls back to the original server-side single-result geocode.
 */
export function LocationAutocomplete({
  id,
  value,
  onChange,
  hasError,
  onBlur,
  onFocus,
  required = false,
}: LocationAutocompleteProps) {
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSeq = useRef(0);

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  function fetchSuggestions(query: string) {
    const seq = (requestSeq.current += 1);
    setLoading(true);
    fetch(`/api/places?q=${encodeURIComponent(query)}`)
      .then((response) => (response.ok ? response.json() : []))
      .then((data: PlaceSuggestion[]) => {
        if (requestSeq.current !== seq) return;
        setSuggestions(Array.isArray(data) ? data : []);
        setHighlighted(-1);
        setOpen(true);
      })
      .catch(() => {
        if (requestSeq.current !== seq) return;
        setSuggestions([]);
      })
      .finally(() => {
        if (requestSeq.current === seq) setLoading(false);
      });
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.value;
    onChange(next);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (next.trim().length < 2) {
      setOpen(false);
      setSuggestions([]);
      return;
    }
    debounceRef.current = setTimeout(() => fetchSuggestions(next.trim()), 300);
  }

  function select(suggestion: PlaceSuggestion) {
    onChange(suggestion.label, { lat: suggestion.lat, lng: suggestion.lng });
    setOpen(false);
    setSuggestions([]);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || suggestions.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlighted((prev) => (prev + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlighted(
        (prev) => (prev - 1 + suggestions.length) % suggestions.length,
      );
    } else if (event.key === "Enter" && highlighted >= 0) {
      event.preventDefault();
      select(suggestions[highlighted]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  const inputClassName = `rounded-md border bg-surface px-3 py-2 text-foreground ${
    hasError ? "border-danger" : "border-border"
  }`;

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        Place of birth
      </label>
      <input
        id={id}
        name="placeOfBirth"
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-listbox`}
        aria-autocomplete="list"
        autoComplete="off"
        value={value}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        onBlur={onBlur}
        aria-required={required}
        onFocus={() => {
          onFocus?.();
          if (suggestions.length > 0) setOpen(true);
        }}
        placeholder="e.g. Prayagraj, India"
        className={inputClassName}
      />
      {open && suggestions.length > 0 && (
        <ul
          id={`${id}-listbox`}
          role="listbox"
          className="absolute top-full z-10 mt-1 max-h-60 w-full overflow-auto rounded-md border border-border bg-surface shadow-md"
        >
          {suggestions.map((suggestion, index) => (
            <li key={`${suggestion.label}-${index}`} role="option" aria-selected={index === highlighted}>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => select(suggestion)}
                onMouseEnter={() => setHighlighted(index)}
                className={`block w-full truncate px-3 py-2 text-left text-sm ${
                  index === highlighted ? "bg-accent text-background" : ""
                }`}
              >
                {suggestion.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      {loading && <p className="text-xs text-foreground/60">Searching places…</p>}
    </div>
  );
}
