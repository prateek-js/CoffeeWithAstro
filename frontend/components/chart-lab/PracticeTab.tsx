"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ChartLabResult } from "./ChartLabResult";
import {
  MAX_CHART_TEXT_LENGTH,
  parseChartText,
  type ParseResult,
} from "@/lib/chart-lab/parse-chart-text";
import {
  fillTheRest,
  placementsToChartPlanets,
} from "@/lib/chart-lab/placements-to-chart";
import { vimshottariFromMoon } from "@/lib/chart-lab/vimshottari";
import { ZODIAC_SIGNS } from "@/lib/moon-transit-engine";
import type { UserProfile } from "@/lib/user-profile";

const EXAMPLES = [
  "Aries ascendant, Moon in 2nd house, Rahu in 4th house",
  "Leo lagna. Sun and Mercury in 10th. Saturn in Libra, retrograde",
  "Moon in Rohini, Jupiter 15 degrees Cancer, Mangal in 7th, Shani in 3rd",
] as const;

const EMPTY = parseChartText("");
const DASHA_HINT = "Add the Moon's nakshatra (for example 'Moon in Rohini') to see the dasha";

export interface PracticeTabProps {
  profile: UserProfile;
  initialText?: string;
}

function completedResult(text: string): ParseResult {
  const parsed = parseChartText(text);
  return parsed.fillRest ? fillTheRest(parsed) : parsed;
}

export function PracticeTab({ profile, initialText = "" }: PracticeTabProps) {
  const [text, setText] = useState(initialText);
  const [result, setResult] = useState<ParseResult>(EMPTY);
  const [copyStatus, setCopyStatus] = useState("");

  useEffect(() => {
    setText(initialText);
  }, [initialText]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setResult(completedResult(text));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [text]);

  const chart = useMemo(() => placementsToChartPlanets(result), [result]);
  const dasha = chart.moonLongitude === null ? null : vimshottariFromMoon(
    chart.moonLongitude,
    { approximate: chart.moonApproximate },
  );
  const hasResult = result.conflicts.length === 0 &&
    (result.ascendantSignIndex !== null || result.placements.length > 0);

  async function copyText() {
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus("Practice text copied.");
    } catch {
      setCopyStatus("Could not copy. Select and copy the text manually.");
    }
  }

  async function copyLink() {
    if (text.length > MAX_CHART_TEXT_LENGTH) {
      setCopyStatus(`This chart has ${text.length} characters; the maximum 500 characters applies to shared links.`);
      return;
    }
    const url = new URL("/dashboard/chart-lab", window.location.origin);
    url.searchParams.set("practice", text);
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopyStatus("Practice link copied.");
    } catch {
      setCopyStatus("Could not copy the link. Check browser clipboard permissions.");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-2xl flex-col gap-3">
        <label htmlFor="practice-chart-text" className="font-serif text-lg font-semibold text-foreground">
          Describe the chart in plain text
        </label>
        <p id="practice-chart-help" className="text-sm text-foreground/70">
          Include an ascendant for house placements. Nothing is sent to a server or stored.
        </p>
        <textarea
          id="practice-chart-text"
          aria-describedby="practice-chart-help"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setCopyStatus("");
          }}
          rows={5}
          className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm text-foreground shadow-sm outline-none placeholder:text-foreground/50 focus:border-primary focus:ring-2 focus:ring-primary/20"
          placeholder="Aries ascendant, Moon in 2nd house, Rahu in 4th house"
        />
        <div className="flex flex-wrap gap-2" aria-label="Example practice charts">
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => setText(example)}
              className="rounded-lg border border-border bg-surface-muted px-3 py-2 text-left text-xs text-foreground/80 transition-colors hover:border-primary/60 hover:text-foreground"
            >
              {example}
            </button>
          ))}
        </div>
        <p className="text-right text-xs text-foreground/60">{text.length} / {MAX_CHART_TEXT_LENGTH} characters</p>
      </div>

      {result.conflicts.length + result.unrecognised.length > 0 ? (
        <ul className="flex flex-col gap-2" aria-label="Chart text problems">
          {[...result.conflicts, ...result.unrecognised].map((issue, index) => (
            <li
              key={`${issue.text}-${index}`}
              role="alert"
              className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
            >
              {issue.message}
            </li>
          ))}
        </ul>
      ) : null}

      {result.missing.map((issue) => (
        <p key={issue.message} className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-foreground">
          {issue.message}
        </p>
      ))}

      {result.placements.length > 0 ? (
        <section aria-labelledby="understood-chart-heading" className="flex flex-col gap-3">
          <h3 id="understood-chart-heading" className="font-serif text-lg font-semibold">What I understood</h3>
          <ul className="flex flex-wrap gap-2">
            {result.placements.map((placement) => (
              <li key={placement.planet} className="rounded-full border border-border bg-surface-muted px-3 py-1 text-xs text-foreground/80">
                {placement.planet}
                {" · "}
                {placement.signIndex === null ? "sign unresolved" : ZODIAC_SIGNS[placement.signIndex]}
                {placement.house === null ? "" : ` · house ${placement.house}`}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {result.unplaced.length > 0 && hasResult ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-foreground/70">Not placed yet: {result.unplaced.join(", ")}</p>
          <Button type="button" variant="outline" onClick={() => setResult((current) => fillTheRest(current))}>
            Fill the rest
          </Button>
        </div>
      ) : null}

      {hasResult ? (
        <ChartLabResult
          planets={chart.planets}
          ascSignIndex={chart.ascSignIndex}
          dasha={dasha}
          dashaHint={chart.moonLongitude === null ? DASHA_HINT : undefined}
          profile={profile}
        />
      ) : null}

      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="outline" onClick={copyText} disabled={!text}>Copy text</Button>
        <Button type="button" variant="outline" onClick={copyLink} disabled={!text}>Copy link</Button>
      </div>
      <p role="status" aria-live="polite" className="min-h-5 text-sm text-foreground/70">{copyStatus}</p>
    </div>
  );
}
