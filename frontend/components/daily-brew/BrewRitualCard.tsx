"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Card } from "@/components/ui/Card";

/**
 * Interactive Brew Ritual (ui-design.md Module 1, TASK-002): a guided
 * pour-over timer with steps, a daily mantra, and a celebratory steam/confetti
 * flourish when the timer completes. Pure CSS animation — the FX plays once
 * per completed brew and respects `prefers-reduced-motion` via the
 * `.brew-ritual-fx` rules in `app/globals.css`.
 */

const BREW_STEPS: { label: string; seconds: number; note: string }[] = [
  { label: "Bloom", seconds: 45, note: "Pour twice the coffee's weight in water. Let the grounds de-gas." },
  { label: "First pour", seconds: 45, note: "Pour in slow spirals up to 60% of your target water." },
  { label: "Second pour", seconds: 45, note: "Top up to full weight with one steady center pour." },
  { label: "Drawdown", seconds: 45, note: "Let the bed settle. Swirl the cup gently." },
];

const TOTAL_SECONDS = BREW_STEPS.reduce((sum, step) => sum + step.seconds, 0);

const DAILY_MANTRAS = [
  "Today's cup: patience steeps faster than worry.",
  "One steady pour at a time — the cosmos handles the rest.",
  "Warm cup, warm mind. Begin.",
  "The stars ground the beans; you grind the day.",
];

function currentStepIndex(elapsed: number): number {
  let acc = 0;
  for (let i = 0; i < BREW_STEPS.length; i++) {
    acc += BREW_STEPS[i].seconds;
    if (elapsed < acc) return i;
  }
  return BREW_STEPS.length - 1;
}

export function BrewRitualCard() {
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const celebrationTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mantra = DAILY_MANTRAS[new Date().getDate() % DAILY_MANTRAS.length];

  const complete = elapsed >= TOTAL_SECONDS;
  const stepIndex = complete ? BREW_STEPS.length - 1 : currentStepIndex(elapsed);
  const step = BREW_STEPS[stepIndex];
  const stepElapsed = complete
    ? step.seconds
    : Math.min(elapsed - BREW_STEPS.slice(0, stepIndex).reduce((s, st) => s + st.seconds, 0), step.seconds);
  const stepProgress = stepElapsed / step.seconds;
  const totalProgress = Math.min(elapsed / TOTAL_SECONDS, 1);

  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => {
      setElapsed((prev) => {
        if (prev + 1 >= TOTAL_SECONDS) {
          clearInterval(interval);
          return TOTAL_SECONDS;
        }
        return prev + 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [running]);

  useEffect(() => {
    if (running && elapsed >= TOTAL_SECONDS) {
      setRunning(false);
      setCelebrating(true);
      celebrationTimeoutRef.current = setTimeout(() => setCelebrating(false), 5000);
    }
  }, [running, elapsed]);

  useEffect(
    () => () => {
      if (celebrationTimeoutRef.current) clearTimeout(celebrationTimeoutRef.current);
    },
    [],
  );

  const start = useCallback(() => {
    if (complete) setElapsed(0);
    setCelebrating(false);
    setRunning(true);
  }, [complete]);

  const reset = useCallback(() => {
    setRunning(false);
    setCelebrating(false);
    setElapsed(0);
  }, []);

  const minutes = Math.floor(elapsed / 60);
  const seconds = elapsed % 60;

  return (
    <Card className="relative border-accent/40 bg-surface" data-testid="brew-ritual-card">
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-foreground/60">Brew Ritual</p>
          <h2 className="mt-1 text-xl font-serif font-semibold">Today&rsquo;s Pour</h2>
        </div>

        {celebrating && (
          <div className="brew-ritual-celebration pointer-events-none absolute" aria-hidden="true">
            {Array.from({ length: 8 }).map((_, i) => (
              <span
                key={i}
                className="brew-ritual-particle"
                style={{ left: `${8 + i * 11}%`, animationDelay: `${i * 0.18}s` }}
              />
            ))}
            <span className="brew-ritual-steam brew-ritual-steam-1" />
            <span className="brew-ritual-steam brew-ritual-steam-2" />
          </div>
        )}

        <div className="flex flex-col items-center gap-2">
          <p className="font-mono text-4xl font-semibold tabular-nums" data-testid="brew-timer">
            {minutes}:{String(seconds).padStart(2, "0")}
          </p>
          <p className="text-sm text-foreground/70">
            {complete ? "Your brew is ready. Enjoy. ☕" : running ? `Step ${stepIndex + 1}: ${step.label}` : "Ready to begin"}
          </p>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
          <div
            className="h-full rounded-full bg-accent transition-all duration-1000"
            style={{ width: `${totalProgress * 100}%` }}
            data-testid="brew-progress"
          />
        </div>

        <ol className="grid gap-2 sm:grid-cols-2">
          {BREW_STEPS.map((s, i) => (
            <li
              key={s.label}
              className={`rounded-lg border p-3 text-xs transition-colors ${
                i === stepIndex && running
                  ? "border-accent/60 bg-surface-muted"
                  : "border-border bg-surface-muted"
              }`}
            >
              <p className="font-medium">
                {i + 1}. {s.label}
                <span className="ml-2 text-foreground/40">{s.seconds}s</span>
              </p>
              <p className="mt-1 text-foreground/60">{s.note}</p>
            </li>
          ))}
        </ol>

        <p className="rounded-lg border border-border bg-surface-muted p-3 text-center font-serif text-sm italic text-foreground/80">
          &ldquo;{mantra}&rdquo;
        </p>

        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-foreground/50">
            Step {stepIndex + 1} of {BREW_STEPS.length}
            {running && (
              <span className="ml-2 hidden sm:inline">
                ({Math.round(stepProgress * 100)}% through this pour)
              </span>
            )}
          </p>
          <div className="flex gap-2">
            {running ? (
              <button
                type="button"
                onClick={() => setRunning(false)}
                className="lofi-target rounded-lg border border-border bg-surface-muted px-4 py-2 text-sm font-medium transition-colors hover:border-primary/60"
              >
                Pause
              </button>
            ) : (
              <button
                type="button"
                onClick={start}
                className="lofi-target rounded-lg border border-primary/50 bg-primary/10 px-4 py-2 text-sm font-medium text-primary transition-colors hover:border-primary"
              >
                {complete ? "Brew again" : elapsed > 0 ? "Resume" : "Begin brew"}
              </button>
            )}
            {elapsed > 0 && (
              <button
                type="button"
                onClick={reset}
                className="lofi-target rounded-lg border border-border bg-surface-muted px-4 py-2 text-sm font-medium transition-colors hover:border-primary/60"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}
