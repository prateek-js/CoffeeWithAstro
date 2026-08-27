"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { SENTIMENT_LABEL, sentimentBadgeVariant } from "@/lib/sentiment";
import { evaluateResultStorageKey, type MatchedRule, type StoredEvaluateResult } from "@/types/evaluate";

export interface ResultsViewProps {
  kundliId: string;
}

function MatchedRuleCard({ rule }: { rule: MatchedRule }) {
  return (
    <Card className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-base font-medium">{rule.name}</h3>
        {rule.is_admin_rule && <Badge variant="primary">Admin</Badge>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={sentimentBadgeVariant(rule.sentiment)}>{SENTIMENT_LABEL[rule.sentiment]}</Badge>
        <span className="text-xs text-foreground/70">Strength: {rule.strength}</span>
      </div>
      <p className="text-sm text-foreground/80">{rule.summary}</p>
    </Card>
  );
}

/**
 * Reads the evaluation result stashed by `RunRulesForm` in `sessionStorage`
 * (see `types/evaluate.ts`'s docstring for why this bridges the two
 * routes) and renders matched rules grouped by category — already
 * pre-grouped and sorted by strength descending server-side by
 * `POST /evaluate` (see `backend/app/routers/evaluate.py`), but each
 * group is re-sorted defensively here in case `sessionStorage` ever holds
 * a stale/hand-edited payload.
 */
export function ResultsView({ kundliId }: ResultsViewProps) {
  const [stored, setStored] = useState<StoredEvaluateResult | null | undefined>(undefined);

  useEffect(() => {
    const raw = window.sessionStorage.getItem(evaluateResultStorageKey(kundliId));
    if (!raw) {
      setStored(null);
      return;
    }

    try {
      setStored(JSON.parse(raw) as StoredEvaluateResult);
    } catch {
      setStored(null);
    }
  }, [kundliId]);

  if (stored === undefined) {
    return <p className="text-sm text-foreground/70">Loading results…</p>;
  }

  if (stored === null) {
    return (
      <p className="text-sm text-foreground/70">
        No results to show yet.{" "}
        <Link
          href={`/dashboard/kundlis/${kundliId}/run-rules`}
          className="text-primary underline underline-offset-4 hover:opacity-80"
        >
          Run the rules first
        </Link>
        .
      </p>
    );
  }

  const categoryEntries = Object.entries(stored.results);

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-foreground/70">
        Divisional chart: <span className="font-medium">{stored.divisionalChart}</span>
      </p>

      {categoryEntries.length === 0 ? (
        <p className="text-sm text-foreground/70">No rules matched this chart.</p>
      ) : (
        categoryEntries.map(([categoryName, rules]) => (
          <section key={categoryName} className="flex flex-col gap-4">
            <SectionHeading as="h2" title={categoryName} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[...rules]
                .sort((a, b) => b.strength - a.strength)
                .map((rule) => (
                  <MatchedRuleCard key={rule.id} rule={rule} />
                ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
