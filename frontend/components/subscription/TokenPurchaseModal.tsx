"use client";

import { useState } from "react";

/**
 * Placeholder token-purchase modal (plan.md Task 21). Shows at least two
 * token pack options priced in ₹; clicking "Buy" never calls any payment
 * gateway — it just swaps the pack's button for a "Coming soon" message,
 * since real payment integration is explicitly out of scope for this
 * task.
 */

interface TokenPack {
  id: string;
  tokens: number;
  priceInRupees: number;
}

const TOKEN_PACKS: TokenPack[] = [
  { id: "pack-100", tokens: 100, priceInRupees: 1000 },
  { id: "pack-300", tokens: 300, priceInRupees: 2500 },
  { id: "pack-1000", tokens: 1000, priceInRupees: 7000 },
];

interface TokenPurchaseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function TokenPurchaseModal({
  isOpen,
  onClose,
}: TokenPurchaseModalProps) {
  const [purchasedPackId, setPurchasedPackId] = useState<string | null>(null);

  if (!isOpen) {
    return null;
  }

  function handleClose() {
    setPurchasedPackId(null);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="token-purchase-modal-title"
        className="w-full max-w-md rounded-lg bg-background p-6 shadow-lg"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2
            id="token-purchase-modal-title"
            className="text-lg font-semibold"
          >
            Buy tokens
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="text-sm text-foreground/60"
          >
            Close
          </button>
        </div>

        <p className="mt-1 text-sm text-foreground/70">
          Tokens power AI assistant questions. Pick a pack below.
        </p>

        <div className="mt-4 flex flex-col gap-3">
          {TOKEN_PACKS.map((pack) => (
            <div
              key={pack.id}
              className="flex items-center justify-between rounded border border-black/10 px-4 py-3 dark:border-white/15"
            >
              <div>
                <p className="font-medium">{pack.tokens} tokens</p>
                <p className="text-sm text-foreground/70">
                  ₹{pack.priceInRupees.toLocaleString("en-IN")}
                </p>
              </div>

              {purchasedPackId === pack.id ? (
                <span className="text-sm font-medium text-foreground/70">
                  Coming soon
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setPurchasedPackId(pack.id)}
                  className="rounded bg-foreground px-3 py-1.5 text-sm font-medium text-background"
                >
                  Buy
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
