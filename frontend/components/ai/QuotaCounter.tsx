"use client";

/**
 * Quota display for the Barista Chat page (plan.md Task 32): shows the
 * free questions remaining and the token balance, updated from each chat
 * response's `{free_questions_remaining, token_balance}` (acceptance
 * criterion 2). Renders nothing until the first quota state arrives.
 */

export interface QuotaCounterProps {
  freeQuestionsRemaining: number | null;
  tokenBalance: number | null;
}

export function QuotaCounter({
  freeQuestionsRemaining,
  tokenBalance,
}: QuotaCounterProps) {
  if (freeQuestionsRemaining === null || tokenBalance === null) {
    return null;
  }

  return (
    <div
      data-testid="quota-counter"
      className="flex items-center gap-4 text-sm"
    >
      <span className="rounded-full border border-black/10 px-3 py-1 dark:border-white/15">
        Free questions left:{" "}
        <span className="font-semibold">{freeQuestionsRemaining}</span>
      </span>
      <span className="rounded-full border border-black/10 px-3 py-1 dark:border-white/15">
        Token balance:{" "}
        <span className="font-semibold">{tokenBalance}</span>
      </span>
    </div>
  );
}
