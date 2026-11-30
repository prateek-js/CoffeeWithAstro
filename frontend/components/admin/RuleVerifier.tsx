"use client";

import { useEffect, useState } from "react";

import { AdminPageHeader, AdminSection, EmptyState, Notice, PageLoading } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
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
 *
 * Styled from the shared admin kit (Task 9 of the admin portal UI
 * cleanup) — `AdminPageHeader`, `AdminSection` and `Notice` with the
 * shared `Button` — with no per-component style constants. Per-component
 * choices:
 *   - The rule picker keeps its `<select>` element, `aria-label` and
 *     option text verbatim; it is not a kit component, so it keeps a plain
 *     token-styled className (the same classes the other converted pages'
 *     selects use).
 *   - The kundli checkboxes keep their element kind, `aria-label`s and
 *     toggle handlers (state-changing controls, ruling R7); each row label
 *     now uses a `Card`-styled token surface via `AdminSection`'s token
 *     classes.
 *   - The "Verify rule" button becomes the shared `Button` (variant
 *     `outline`, its old bordered look) with the same label logic.
 *   - The page-level loading state becomes `PageLoading` (the smoke test
 *     pins the "Loading..." wording, which the kit component keeps as its
 *     visually-hidden label); the "No saved kundlis yet." empty state
 *     becomes `EmptyState` (the smoke test matches that title text).
 *     The smoke test also pins `verify-results`, the matched/not-matched
 *     wordings and the per-kundli error text — all kept verbatim; the
 *     per-kundli error stays an inline token-styled span (a boxed
 *     `Notice` would outweigh the tiny result-row line it sits in).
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
      <AdminPageHeader
        title="Rule Verification"
        description="Run a rule through the real evaluation pipeline against saved kundlis to sanity-check it before relying on it."
      />

      {isLoading && <PageLoading />}
      {error && <Notice tone="danger">{error}</Notice>}

      {!isLoading && !error && (
        <>
          <div className="flex max-w-md flex-col gap-1">
            <label htmlFor="verify-rule" className="text-sm font-medium">
              Rule
            </label>
            <select
              id="verify-rule"
              aria-label="Rule to verify"
              value={selectedRuleId}
              onChange={(event) => {
                setSelectedRuleId(event.target.value);
                setResults([]);
              }}
              className="lofi-target rounded-md border border-border bg-surface px-3 py-2 text-foreground outline-none transition-colors focus:border-primary"
            >
              <option value="">Select a rule…</option>
              {rules.map((rule) => (
                <option key={rule.id} value={rule.id}>
                  {rule.name} ({rule.is_admin_rule ? "Admin" : rule.user_email ?? rule.user_id})
                </option>
              ))}
            </select>
          </div>

          <AdminSection title={`Kundlis (${selectedKundliIds.length} selected)`}>
            {kundlis.length === 0 && <EmptyState title="No saved kundlis yet." />}
            <div className="flex flex-col gap-2">
              {kundlis.map((kundli) => (
                <label
                  key={kundli.id}
                  className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-sm"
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
          </AdminSection>

          <div>
            <Button
              type="button"
              variant="outline"
              onClick={runVerification}
              disabled={!canRun}
            >
              {isRunning ? "Verifying…" : "Verify rule"}
            </Button>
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
                    className="rounded-xl border border-border bg-surface p-4 shadow-sm"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs text-foreground/80">
                        {kundli?.name ?? result.kundli_id}
                      </span>
                      {result.error ? (
                        <span className="text-xs text-danger">{result.error}</span>
                      ) : result.matched ? (
                        <span className="text-xs font-medium text-success">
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
