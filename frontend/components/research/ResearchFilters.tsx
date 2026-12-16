"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { CHART_PLANET_ORDER } from "@/lib/chart-lab/vocabulary";
import { NAKSHATRAS, ZODIAC_SIGNS } from "@/lib/moon-transit-engine";

const SELECT_CLASS = "w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-foreground";
const INPUT_CLASS = SELECT_CLASS;

export function ResearchFilters({ onApply }: { onApply: (filters: string) => void }) {
  const [ascSign, setAscSign] = useState("");
  const [moonSign, setMoonSign] = useState("");
  const [moonNakshatra, setMoonNakshatra] = useState("");
  const [dashaLord, setDashaLord] = useState("");
  const [planet, setPlanet] = useState("Sun");
  const [dimension, setDimension] = useState<"sign" | "house">("sign");
  const [placementValue, setPlacementValue] = useState("");
  const [error, setError] = useState("");

  function apply(event: FormEvent) {
    event.preventDefault();
    if (placementValue && !planet) {
      setError("Choose a planet for the placement filter.");
      return;
    }
    setError("");
    const params = new URLSearchParams();
    if (ascSign) params.set("ascSign", ascSign);
    if (moonSign) params.set("moonSign", moonSign);
    if (moonNakshatra) params.set("moonNakshatra", moonNakshatra);
    if (dashaLord) params.set("dashaLord", dashaLord);
    if (placementValue) params.set("placement", `${planet}:${dimension}:${placementValue}`);
    onApply(params.toString());
  }

  function validatePlacementValue() {
    if (!placementValue) {
      setError("");
      return;
    }
    const parsed = /^\d+$/.test(placementValue) ? Number(placementValue) : NaN;
    const valid = Number.isInteger(parsed) &&
      (dimension === "sign" ? parsed >= 0 && parsed <= 11 : parsed >= 1 && parsed <= 12);
    setError(valid ? "" : `Enter ${dimension === "sign" ? "a sign from 0–11" : "a house from 1–12"}.`);
  }

  function reset() {
    setAscSign("");
    setMoonSign("");
    setMoonNakshatra("");
    setDashaLord("");
    setPlanet("Sun");
    setDimension("sign");
    setPlacementValue("");
    setError("");
    onApply("");
  }

  return (
    <form onSubmit={apply} className="grid gap-4 rounded-xl border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Research chart filters">
      <label className="flex flex-col gap-1 text-sm font-medium">Ascendant
        <select className={SELECT_CLASS} value={ascSign} onChange={(event) => setAscSign(event.target.value)}>
          <option value="">Any ascendant</option>
          {ZODIAC_SIGNS.map((sign, index) => <option key={sign} value={index}>{sign}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">Moon sign
        <select className={SELECT_CLASS} value={moonSign} onChange={(event) => setMoonSign(event.target.value)}>
          <option value="">Any Moon sign</option>
          {ZODIAC_SIGNS.map((sign, index) => <option key={sign} value={index}>{sign}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">Moon nakshatra
        <select className={SELECT_CLASS} value={moonNakshatra} onChange={(event) => setMoonNakshatra(event.target.value)}>
          <option value="">Any nakshatra</option>
          {NAKSHATRAS.map((nakshatra, index) => <option key={nakshatra.name} value={index}>{nakshatra.name}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">Birth Mahadasha
        <select className={SELECT_CLASS} value={dashaLord} onChange={(event) => setDashaLord(event.target.value)}>
          <option value="">Any lord</option>
          {CHART_PLANET_ORDER.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">Planet
        <select className={SELECT_CLASS} value={planet} onChange={(event) => setPlanet(event.target.value)}>
          {CHART_PLANET_ORDER.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">Placement type
        <select className={SELECT_CLASS} value={dimension} onChange={(event) => setDimension(event.target.value === "house" ? "house" : "sign")}>
          <option value="sign">In sign</option>
          <option value="house">In house</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">Sign or house
        <input
          className={INPUT_CLASS}
          inputMode="numeric"
          placeholder={dimension === "sign" ? "0–11" : "1–12"}
          value={placementValue}
          onFocus={() => setError("")}
          onBlur={validatePlacementValue}
          onChange={(event) => setPlacementValue(event.target.value)}
        />
      </label>
      <div className="flex flex-wrap items-end gap-3 sm:col-span-2 lg:col-span-3">
        <Button type="submit" size="sm">Apply filters</Button>
        <Button type="button" size="sm" variant="outline" onClick={reset}>Reset filters</Button>
      </div>
      {error ? <p role="alert" className="text-sm text-danger sm:col-span-2 lg:col-span-3">{error}</p> : null}
    </form>
  );
}
