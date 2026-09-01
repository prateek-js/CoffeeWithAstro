"use client";

import { useEffect, useState } from "react";

import type { AdminKundliOption, VerifyRuleResult } from "@/types/admin-verify";

/**
 * Rule Verification tab client orchestrator (Task 41).
 *
 * Loads every rule visible to the admin (`GET /api/admin/rules` — every
 * rule in the system, since the caller is an ADMIN) and every saved kundli
 * in the system (`GET /api/admin/verify`) in parallel, then lets the admin
 * pick one rule and any number of kundlis and run the REAL Task 16 rule
 * evaluation pipeline against each selected kundli — one
 * `POST /api/admin/verify` call per kundli, executed serially. Results
 * render per-kundli as matched (with category + strength) or not matched.
 *
 * This intentionally does NOT reuse the untracked scaffold's mock
 * evaluation over SAMPLE_PROFILES — the point of this tab is sanity-
 * checking rules against real charts.
 */
export default function RuleVerifier() {
  const [rules, setRules] = useState<AdminRuleOption[]>([]);
  const [kundlis, setKundlis] = useState<AdminKundliOption[]>([]);
  const [selectedRuleId, setSelectedRuleId] = useState<string>("");
  const [selectedKundliIds, setSelectedKundliIds] = useState<string[]>([]);
  const [results, setResults] = useState<VerifyRuleResult[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const [rulesResponse, kundlisResponse] = await Promise.all([
          fetch("/api/admin/rules"),
          fetch("/api/admin/verify"),
        ]);

        if (!rulesResponse.ok || !kundlisResponse.ok) {
          if (!cancelled) setError("Failed to load rules and kundlis.");
          return;
        }

        const rulesData = (await rulesResponse.json()) as AdminRuleOption[];
        const kundlisData = (await kundlisResponse.json()) as AdminKundliOption[];

        if (!cancelled) {
          setRules(rulesData);
          setKundlis(kundlisData);
        }
      } catch {
        if (!cancelled) setError("Failed to load rules and kundlis.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  function toggleKundli(kundliId: string) {
    setSelectedKundliIds((current) =>
      current.includes(kundliId)
        ? current.filter((id) => id !== kundliId)
        : [...current, kundliId],
    );
  }

  async function runVerification() {
    if (!selectedRuleId || selectedKundliIds.length === 0) return;

    setIsRunning(true);
    setError(null);
    setResults([]);

    // Serial, in selection order — keeps load on FastAPI's chart
    // generation predictable and mirrors how an admin would read the
    // results one kundli at a time.
    const collected: VerifyRuleResult[] = [];
    for (const kundliId of selectedKundliIds) {
      try {
        const response = await fetch("/api/admin/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rule_id: selectedRuleId, kundli_id: kundliId }),
        });

        if (!response.ok) {
          collected.push({ kundli_id: kundliId, matched: false, error: `HTTP ${response.status}` });
          continue;
        }

        collected.push((await response.json()) as VerifyRuleResult);
      } catch {
        collected.push({ kundli_id: kundliId, matched: false, error: "Request failed" });
      }
    }

    setResults(collected);
    setIsRunning(false);
  }

  const kundliById = new Map(kundlis.map((kundli) => [kundli.id, kundli]));
  const canRun = Boolean(selectedRuleId) && selectedKundliIds.length > 0 && !isRunning;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Rule Verification</h1>
        <p className="mt-1 text-sm text-foreground/70">
          Run a rule through the real evaluation pipeline against saved kundlis to sanity-check
          it before relying on it.
        </p>
      </div>

      {isLoading && <p className="text-sm text-foreground/60">Loading...</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {!isLoading && !error && (
        <>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Rule</span>
            <select
              aria-label="Rule to verify"
              value={selectedRuleId}
              onChange={(event) => {
                setSelectedRuleId(event.target.value);
                setResults([]);
              }}
              className="max-w-md rounded-xl border border-black/10 bg-background px-3 py-2 dark:border-white/15"
            >
              <option value="">Select a rule…</option>
              {rules.map((rule) => (
                <option key={rule.id} value={rule.id}>
                  {rule.name} ({rule.is_admin_rule ? "Admin" : rule.user_email ?? rule.user_id})
                </option>
              ))}
            </select>
          </label>

          <fieldset className="flex flex-col gap-2 text-sm">
            <legend className="mb-1 font-medium">
              Kundlis ({selectedKundliIds.length} selected)
            </legend>
            {kundlis.length === 0 && <p className="text-foreground/60">No saved kundlis yet.</p>}
            <div className="flex max-w-2xl flex-col gap-1">
              {kundlis.map((kundli) => (
                <label
                  key={kundli.id}
                  className="flex items-center gap-2 rounded-xl border border-black/10 px-3 py-2 dark:border-white/15"
                >
                  <input
                    type="checkbox"
                    aria-label={`Verify against ${kundli.name}`}
                    checked={selectedKundliIds.includes(kundli.id)}
                    onChange={() => toggleKundli(kundli.id)}
                  />
                  <span className="font-mono text-xs text-foreground/80">{kundli.name}</span>
                  <span className="text-foreground/60">{kundli.place_of_birth}</span>
                  <span className="ml-auto text-xs text-foreground/50">
                    {kundli.user_email ?? "unknown owner"}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <button
              type="button"
              onClick={runVerification}
              disabled={!canRun}
              className="rounded-xl border border-black/10 px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15"
            >
              {isRunning ? "Verifying…" : "Verify rule"}
            </button>
          </div>

          {results.length > 0 && (
            <div className="flex flex-col gap-2" data-testid="verify-results">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-foreground/60">
                Results
              </h2>
              {results.map((result) => {
                const kundli = kundliById.get(result.kundli_id);
                return (
                  <div
                    key={result.kundli_id}
                    className="rounded-2xl border border-black/10 p-4 dark:border-white/15"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs text-foreground/80">
                        {kundli?.name ?? result.kundli_id}
                      </span>
                      {result.error ? (
                        <span className="text-xs text-red-600">{result.error}</span>
                      ) : result.matched ? (
                        <span className="text-xs font-medium text-emerald-600">
                          MATCHED{result.category ? ` — ${result.category}` : ""}
                        </span>
                      ) : (
                        <span className="text-xs text-foreground/60">not matched</span>
                      )}
                    </div>
                    {result.matched && result.rule && (
                      <p className="mt-1 text-xs text-foreground/70">
                        strength {String(result.rule.strength ?? "—")} ·{" "}
                        {String(result.rule.summary ?? "no summary")}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Narrow rule option shape used by the picker (from `GET /api/admin/rules`). */
interface AdminRuleOption {
  id: string;
  name: string;
  is_admin_rule: boolean;
  user_email: string | null;
  user_id: string;
}
