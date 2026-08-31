import { Card } from "@/components/ui/Card";

/**
 * The 8-factor Ashta Koota breakdown for the Synastry page (plan.md Task
 * 29): one row per factor with a score/max label and a proportional bar,
 * plus the total score out of 36 and its percentage. All colors come from
 * Task 25's theme tokens.
 */

export interface SynastryFactor {
  score: number;
  max_score: number;
  insight: string;
}

export interface GunaBreakdownProps {
  breakdown: Record<string, SynastryFactor>;
  totalScore: number;
  maxScore: number;
  percentage: number;
  moonA?: { sign_name?: string | null; nakshatra_name?: string | null } | null;
  moonB?: { sign_name?: string | null; nakshatra_name?: string | null } | null;
}

const FACTOR_ORDER = [
  "Varna",
  "Vashya",
  "Tara",
  "Yoni",
  "Graha Maitri",
  "Gana",
  "Bhakoot",
  "Nadi",
];

export function GunaBreakdown({
  breakdown,
  totalScore,
  maxScore,
  percentage,
  moonA,
  moonB,
}: GunaBreakdownProps) {
  // Any factor the backend didn't return (defensive: the backend always
  // returns all 8) still renders, as an unscored 0/max row.
  const factors = FACTOR_ORDER.map((name) => ({
    name,
    factor: breakdown[name] ?? { score: 0, max_score: 0, insight: "" },
  }));

  return (
    <Card>
      <div className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between">
          <h3 className="text-lg font-semibold">Ashta Koota breakdown</h3>
          <p className="text-sm" data-testid="guna-total">
            <span className="text-xl font-semibold">{totalScore}</span>
            <span className="text-foreground/60"> / {maxScore}</span>{" "}
            <span className="text-foreground/60">({percentage}%)</span>
          </p>
        </div>

        {(moonA?.sign_name || moonB?.sign_name) && (
          <p className="text-sm text-foreground/70" data-testid="guna-moons">
            {moonA?.sign_name ?? "—"} Moon ({moonA?.nakshatra_name ?? "—"}) vs{" "}
            {moonB?.sign_name ?? "—"} Moon ({moonB?.nakshatra_name ?? "—"})
          </p>
        )}

        <div className="flex flex-col gap-3" data-testid="guna-factors">
          {factors.map(({ name, factor }) => {
            const widthPct =
              factor.max_score > 0
                ? Math.min(100, (factor.score / factor.max_score) * 100)
                : 0;
            return (
              <div key={name} className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-medium">{name}</span>
                  <span className="text-foreground/70" data-testid={`guna-score-${name}`}>
                    {factor.score} / {factor.max_score}
                  </span>
                </div>
                <div
                  className="h-2 w-full overflow-hidden rounded-full bg-surface-muted"
                  role="progressbar"
                  aria-valuenow={factor.score}
                  aria-valuemin={0}
                  aria-valuemax={factor.max_score}
                  aria-label={`${name}: ${factor.score} of ${factor.max_score}`}
                >
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${roundPct(widthPct)}%` }}
                    data-testid={`guna-bar-${name}`}
                  />
                </div>
                {factor.insight && (
                  <p className="text-xs text-foreground/60">{factor.insight}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}

function roundPct(pct: number): number {
  return Math.round(pct * 10) / 10;
}
