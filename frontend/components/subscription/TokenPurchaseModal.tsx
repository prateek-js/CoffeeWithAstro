"use client";

import { useState } from "react";

/**
 * Simulated credit-pack purchase modal (plan.md Task 42).
 *
 * Supersedes the Task 21 placeholder ("Coming soon"): each pack now calls
 * `POST /api/subscription/purchase-pack` (proxied to FastAPI's
 * `POST /subscription/purchase-pack`), which credits the pack's base amount
 * + bonus to the caller's `tokenBalance` — a clearly-labeled SIMULATED
 * checkout; no payment provider is contacted (real payments are Task 43).
 *
 * Pack ids/amounts/bonuses mirror the backend catalog in
 * `backend/app/ai_quota_config.py` (validation lives there — an unknown id
 * is rejected 422 upstream and surfaces as an inline error here).
 */

interface TokenPack {
  id: string;
  priceInRupees: number;
  label: string;
}

const TOKEN_PACKS: TokenPack[] = [
  {
    id: "pack-500",
    priceInRupees: 1000,
    label: "500 credits",
  },
  {
    id: "pack-1000",
    priceInRupees: 2000,
    label: "1000 credits + 10% bonus (1100 total)",
  },
  {
    id: "pack-5000",
    priceInRupees: 7000,
    label: "5000 credits + 20% bonus (6000 total)",
  },
];

interface TokenPurchaseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type PurchaseState =
  | { kind: "idle" }
  | { kind: "purchasing"; packId: string }
  | { kind: "done"; packId: string; creditsAdded: number }
  | { kind: "error"; packId: string; message: string };

export function TokenPurchaseModal({
  isOpen,
  onClose,
}: TokenPurchaseModalProps) {
  const [state, setState] = useState<PurchaseState>({ kind: "idle" });

  if (!isOpen) {
    return null;
  }

  async function handleBuy(packId: string) {
    setState({ kind: "purchasing", packId });
    try {
      const response = await fetch("/api/subscription/purchase-pack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pack_id: packId }),
      });
      const data = (await response.json().catch(() => null)) as {
        credits_added?: number;
      } | null;
      if (!response.ok) {
        setState({
          kind: "error",
          packId,
          message:
            response.status === 422
              ? "That pack is not available. Please pick one of the listed packs."
              : "Purchase failed. Please try again.",
        });
        return;
      }
      setState({
        kind: "done",
        packId,
        creditsAdded: data?.credits_added ?? 0,
      });
    } catch {
      setState({
        kind: "error",
        packId,
        message: "Could not reach the server. Please try again.",
      });
    }
  }

  function handleClose() {
    setState({ kind: "idle" });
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
          Tokens power AI features. Pick a pack below.
        </p>
        <p
          className="mt-1 text-xs font-medium text-foreground/60"
          data-testid="token-purchase-simulated-note"
        >
          Simulated checkout — no real payment is taken (coming in a later release).
        </p>

        <div className="mt-4 flex flex-col gap-3">
          {TOKEN_PACKS.map((pack) => (
            <div
              key={pack.id}
              className="flex items-center justify-between rounded border border-black/10 px-4 py-3 dark:border-white/15"
            >
              <div>
                <p className="font-medium">{pack.label}</p>
                <p className="text-sm text-foreground/70">
                  ₹{pack.priceInRupees.toLocaleString("en-IN")}
                </p>
              </div>

              {state.kind === "done" && state.packId === pack.id ? (
                <span
                  className="text-sm font-medium text-foreground/70"
                  data-testid={`pack-${pack.id}-success`}
                >
                  +{state.creditsAdded} credits added
                </span>
              ) : state.kind === "error" && state.packId === pack.id ? (
                <span className="text-sm text-red-600 dark:text-red-400">
                  {state.message}
                </span>
              ) : (
                <button
                  type="button"
                  disabled={state.kind === "purchasing"}
                  onClick={() => handleBuy(pack.id)}
                  data-testid={`pack-${pack.id}-buy`}
                  className="rounded bg-foreground px-3 py-1.5 text-sm font-medium text-background disabled:opacity-60"
                >
                  {state.kind === "purchasing" && state.packId === pack.id
                    ? "Buying…"
                    : "Buy"}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
