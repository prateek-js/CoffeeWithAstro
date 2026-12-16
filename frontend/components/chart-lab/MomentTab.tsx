"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { LocationAutocomplete } from "@/components/kundli/LocationAutocomplete";
import { ChartLabResult } from "./ChartLabResult";
import { SaveMomentChart } from "./SaveMomentChart";
import { decryptChartPayload } from "@/lib/chart-crypto";
import { summaryFromBackendTree, type DashaSummary } from "@/lib/chart-lab/vimshottari";
import type { UserProfile } from "@/lib/user-profile";
import { attachHouseNumbers, type ChartData, type RawChartData } from "@/types/chart";

export interface MomentInput {
  date: string;
  time: string;
  placeLabel: string;
  latitude: number;
  longitude: number;
}

interface SuccessfulMoment {
  input: MomentInput;
  chart: ChartData;
  dasha: DashaSummary;
  timeZone: string | null;
  operationKey: string;
}

function localDateValue(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function localTimeValue(date: Date): string {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export interface MomentTabProps {
  profile: UserProfile;
  chartCount?: number;
  maxFreeKundlis?: number | null;
  showUpgrade?: boolean;
}

export function MomentTab({
  profile,
  chartCount = 0,
  maxFreeKundlis = null,
  showUpgrade = false,
}: MomentTabProps) {
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [placeLabel, setPlaceLabel] = useState("");
  const [coordinates, setCoordinates] = useState<{ lat: number; lng: number } | null>(null);
  const [houseSystem, setHouseSystem] = useState<"P" | "W">("P");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successful, setSuccessful] = useState<SuccessfulMoment | null>(null);
  const requestSequence = useRef(0);

  function invalidateResult() {
    requestSequence.current += 1;
    setLoading(false);
    setSuccessful(null);
    setError("");
  }

  function useCurrentMoment() {
    invalidateResult();
    const now = new Date();
    setDate(localDateValue(now));
    setTime(localTimeValue(now));
    navigator.geolocation?.getCurrentPosition((position) => {
      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;
      setCoordinates({ lat: latitude, lng: longitude });
      setPlaceLabel(`Current location (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`);
    }, () => {
      // Keep the selected place when geolocation is denied or unavailable.
    });
  }

  function validateMomentField(field: "date" | "time" | "place") {
    const message = field === "date" && !date ? "Moment date is required."
      : field === "time" && !time ? "Moment time is required."
        : field === "place" && (!placeLabel || !coordinates) ? "Choose a place suggestion for the moment place."
          : "";
    setError(message);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!date || !time || !coordinates || !placeLabel) {
      setError("Choose a place suggestion and enter both the moment date and time.");
      return;
    }

    const sequence = requestSequence.current + 1;
    requestSequence.current = sequence;
    const input: MomentInput = {
      date,
      time,
      placeLabel,
      latitude: coordinates.lat,
      longitude: coordinates.lng,
    };
    setLoading(true);
    setError("");
    setSuccessful(null);

    try {
      const response = await fetch("/api/chart-lab/moment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, time, latitude: coordinates.lat, longitude: coordinates.lng, houseSystem }),
      });
      if (requestSequence.current !== sequence) return;
      if (!response.ok) {
        const data = await response.json().catch(() => null) as { detail?: unknown; error?: unknown } | null;
        const message = typeof data?.detail === "string" ? data.detail
          : typeof data?.error === "string" ? data.error
            : "Could not calculate this moment.";
        if (requestSequence.current === sequence) {
          setError(message);
          setLoading(false);
        }
        return;
      }

      const raw = await decryptChartPayload<RawChartData>(await response.arrayBuffer(), "moment");
      const chart: ChartData = {
        ...raw,
        planets: attachHouseNumbers(raw.planets, raw.chalit),
      };
      const dasha = summaryFromBackendTree(raw.dashas);
      if (requestSequence.current !== sequence) return;
      setSuccessful({
        input,
        chart,
        dasha,
        timeZone: raw.birth_timezone ?? null,
        operationKey: crypto.randomUUID(),
      });
      setLoading(false);
    } catch {
      if (requestSequence.current === sequence) {
        setError("Could not calculate this moment. Please try again.");
        setLoading(false);
      }
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={handleSubmit} className="flex max-w-2xl flex-col gap-4" aria-busy={loading}>
        <p className="text-xs text-foreground/65">Date, time and place are required. House system is optional and defaults to Placidus.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-medium text-foreground">
            Moment date
            <input
              type="date"
              aria-required="true"
              value={date}
              onFocus={() => setError("")}
              onBlur={() => validateMomentField("date")}
              onChange={(event) => {
                invalidateResult();
                setDate(event.target.value);
              }}
              className="rounded-md border border-border bg-surface px-3 py-2 text-foreground"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-foreground">
            Moment time
            <input
              type="time"
              aria-required="true"
              value={time}
              onFocus={() => setError("")}
              onBlur={() => validateMomentField("time")}
              onChange={(event) => {
                invalidateResult();
                setTime(event.target.value);
              }}
              className="rounded-md border border-border bg-surface px-3 py-2 text-foreground"
            />
          </label>
        </div>

        <LocationAutocomplete
          id="moment-place"
          required
          onFocus={() => setError("")}
          onBlur={() => validateMomentField("place")}
          value={placeLabel}
          onChange={(value, picked) => {
            invalidateResult();
            setPlaceLabel(value);
            setCoordinates(picked ?? null);
          }}
        />

        <label className="flex max-w-xs flex-col gap-1 text-sm font-medium text-foreground">
          House system
          <select
            value={houseSystem}
            onChange={(event) => {
              invalidateResult();
              setHouseSystem(event.target.value === "W" ? "W" : "P");
            }}
            className="rounded-md border border-border bg-surface px-3 py-2 text-foreground"
          >
            <option value="P">Placidus</option>
            <option value="W">Whole Sign</option>
          </select>
        </label>

        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="outline" onClick={useCurrentMoment}>Now, here</Button>
          <Button type="submit" isLoading={loading}>Get chart</Button>
        </div>
      </form>

      {error ? <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm text-danger">{error}</p> : null}

      {successful ? (
        <>
          <p className="text-sm text-foreground/70">
            Time zone: {successful.timeZone ?? "Local Mean Time fallback"}
          </p>
          <ChartLabResult
            planets={successful.chart.planets}
            ascSignIndex={successful.chart.planets.find((planet) => planet.name === "Ascendant")?.sign_index ?? null}
            dasha={successful.dasha}
            profile={profile}
          />
          <SaveMomentChart
            moment={successful.input}
            operationKey={successful.operationKey}
            chartCount={chartCount}
            maxFreeKundlis={maxFreeKundlis}
            showUpgrade={showUpgrade}
          />
        </>
      ) : null}
    </div>
  );
}
