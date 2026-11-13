"use client";

import { useState } from "react";

import { DreamOutput } from "@/components/dream/DreamOutput";
import { QuotaCounter } from "@/components/ai/QuotaCounter";
import { InsufficientTokensNotice } from "@/components/ai/InsufficientTokensNotice";
import { TokenPurchaseModal } from "@/components/subscription/TokenPurchaseModal";
import { Button } from "@/components/ui/Button";
import { CosmicBrewLoader } from "@/components/ui/CosmicBrewLoader";
import { GlassCard } from "@/components/ui/GlassCard";
import { useDreamInterpret } from "@/hooks/useDreamInterpret";

/**
 * Client-side orchestrator for the Dream Interpreter page (TASK-010):
 * owns the `useDreamInterpret` state, the dream form (text, datetime,
 * location, context flags, dreamer role), and the result rendering.
 * A 402 `quota_exhausted` response shows an inline insufficient-tokens
 * notice whose CTA opens Task 21's `TokenPurchaseModal` — the same
 * convention as the Coffee Reader.
 */

const DREAMER_ROLES: {
  value: "ordinary" | "scholar_priest" | "ruler_leader";
  label: string;
}[] = [
  { value: "ordinary", label: "Ordinary" },
  { value: "scholar_priest", label: "Scholar / Priest" },
  { value: "ruler_leader", label: "Ruler / Leader" },
];

const CONTEXT_FLAGS: {
  key: "daytimeDream" | "recalledLate" | "afterNightmare" | "sick";
  label: string;
}[] = [
  { key: "daytimeDream", label: "Daytime dream (nap)" },
  { key: "recalledLate", label: "Recalled late" },
  { key: "afterNightmare", label: "After a nightmare" },
  { key: "sick", label: "Feeling unwell" },
];

function localDatetimeValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export interface DreamInterpreterProps {
  kundliId?: string;
}

export function DreamInterpreter({ kundliId }: DreamInterpreterProps) {
  const { result, quota, loading, error, interpret } = useDreamInterpret();
  const [dreamText, setDreamText] = useState("");
  const [dreamDatetime, setDreamDatetime] = useState(() =>
    localDatetimeValue(new Date())
  );
  const [location, setLocation] = useState("");
  const [flags, setFlags] = useState({
    daytimeDream: false,
    recalledLate: false,
    afterNightmare: false,
    sick: false,
  });
  const [dreamerRole, setDreamerRole] = useState<
    "ordinary" | "scholar_priest" | "ruler_leader"
  >("ordinary");
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);
  const [insufficientTokens, setInsufficientTokens] = useState(false);

  const textTooShort = dreamText.trim().length < 20;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || textTooShort || !location.trim()) {
      return;
    }
    setInsufficientTokens(false);
    const outcome = await interpret({
      dreamText,
      dreamDatetime: new Date(dreamDatetime).toISOString(),
      location,
      kundliId,
      ...flags,
      dreamerRole,
    });
    if (outcome.kind === "quota_exhausted") {
      setInsufficientTokens(true);
    }
  }

  function toggleFlag(key: keyof typeof flags) {
    setFlags((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <div
      data-spec-id="dream-interpreter"
      data-spec-label="Dream Interpreter"
      className="flex flex-col gap-4"
    >
      <div className="flex items-center justify-between">
        <QuotaCounter
          freeQuestionsRemaining={quota?.freeQuestionsRemaining ?? null}
          tokenBalance={quota?.tokenBalance ?? null}
        />
      </div>

      <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
        <div className="flex flex-col gap-1">
          <label htmlFor="dream-text" className="text-sm font-medium">
            The dream
          </label>
          <textarea
            id="dream-text"
            value={dreamText}
            onChange={(event) => setDreamText(event.target.value)}
            rows={5}
            maxLength={5000}
            placeholder="Describe your dream — what happened, who appeared, how it felt. At least 20 characters."
            className="rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-foreground/45 outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-accent/30"
          />
          <span className="text-xs text-foreground/55">
            {textTooShort
              ? `${20 - dreamText.trim().length} more characters needed`
              : "Swapna Prasna reads the dream as an omen cast at the moment it occurred."}
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <label htmlFor="dream-datetime" className="text-sm font-medium">
              When you had it
            </label>
            <input
              id="dream-datetime"
              type="datetime-local"
              value={dreamDatetime}
              onChange={(event) => setDreamDatetime(event.target.value)}
              className="rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-accent/30"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="dream-location" className="text-sm font-medium">
              Where you were
            </label>
            <input
              id="dream-location"
              type="text"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              placeholder="e.g. Delhi, India"
              className="rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-foreground/45 outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-accent/30"
            />
          </div>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">Context</legend>
          <div className="flex flex-wrap gap-2">
            {CONTEXT_FLAGS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                aria-pressed={flags[key]}
                onClick={() => toggleFlag(key)}
                className={`rounded-full border px-3 py-1 text-xs ${
                  flags[key]
                    ? "border-accent bg-accent/10 text-accent"
                    : "border-border text-foreground/70"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-col gap-1">
          <label htmlFor="dreamer-role" className="text-sm font-medium">
            Dreamer role <span className="text-foreground/60">(optional)</span>
          </label>
          <select
            id="dreamer-role"
            value={dreamerRole}
            onChange={(event) =>
              setDreamerRole(
                event.target.value as
                  | "ordinary"
                  | "scholar_priest"
                  | "ruler_leader"
              )
            }
            className="w-fit rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-accent/30"
          >
            {DREAMER_ROLES.map(({ value, label }) => (
              <option key={value} value={value} className="bg-surface text-foreground">
                {label}
              </option>
            ))}
          </select>
        </div>

        <Button
          type="submit"
          data-testid="dream-submit"
          disabled={loading || textTooShort || !location.trim()}
          isLoading={loading}
          className="w-fit"
        >
          {loading ? "Consulting the night…" : "Interpret my dream"}
        </Button>
      </form>

      {loading && (
        <GlassCard glow className="p-2">
          <CosmicBrewLoader
            variant="compact"
            title="Casting Your Dream Prasna..."
            subtitle="Tracing lunar nakshatras and midnight omens"
          />
        </GlassCard>
      )}

      {insufficientTokens && (
        <InsufficientTokensNotice onGetTokens={() => setIsPurchaseModalOpen(true)} />
      )}

      {error && <p className="text-sm text-danger">{error}</p>}

      {result && !loading && <DreamOutput result={result} />}

      <TokenPurchaseModal
        isOpen={isPurchaseModalOpen}
        onClose={() => setIsPurchaseModalOpen(false)}
      />
    </div>
  );
}
