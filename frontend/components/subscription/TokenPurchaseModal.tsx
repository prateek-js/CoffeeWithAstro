"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";

import type { CreditPack } from "@/types/subscription";

/**
 * Credit-pack purchase modal (Task G).
 *
 * Fetches the live, admin-configurable pack catalog from
 * `GET /api/subscription/credit-packs` (replacing the hardcoded mirror of
 * `backend/app/ai_quota_config.py`'s old in-memory list). Each pack's Buy
 * button starts a checkout via `POST /api/payments/initiate` with
 * `kind: "credit_pack"` and navigates to the returned `redirect_url` —
 * Task C's existing `/checkout/[id]` polling page handles the rest
 * unchanged (the mobile app keeps the old instant
 * `POST /subscription/purchase-pack` flow).
 *
 * An unknown pack id is rejected 422 upstream (`unknown_reference`) and
 * surfaces as an inline error.
 */

interface TokenPurchaseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type LoadState =
  | { kind: "loading" }
  | { kind: "loaded"; packs: CreditPack[] }
  | { kind: "loadError" };

type BuyState =
  | { kind: "idle" }
  | { kind: "buying"; packId: string }
  | { kind: "error"; packId: string; message: string };

export function TokenPurchaseModal({
  isOpen,
  onClose,
}: TokenPurchaseModalProps) {
  const router = useRouter();
  const [loadState, setLoadState] = useState<LoadState>({ kind: "loading" });
  const [buyState, setBuyState] = useState<BuyState>({ kind: "idle" });

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    let cancelled = false;

    async function load() {
      setLoadState({ kind: "loading" });
      try {
        const response = await fetch("/api/subscription/credit-packs");
        if (!response.ok) {
          if (!cancelled) setLoadState({ kind: "loadError" });
          return;
        }
        const packs = (await response.json()) as CreditPack[];
        if (!cancelled) setLoadState({ kind: "loaded", packs });
      } catch {
        if (!cancelled) setLoadState({ kind: "loadError" });
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }

  async function handleBuy(packId: string) {
    setBuyState({ kind: "buying", packId });
    try {
      const response = await fetch("/api/payments/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "credit_pack", reference_id: packId }),
      });

      if (response.status === 401) {
        router.push("/signin");
        return;
      }

      const data = (await response.json().catch(() => null)) as {
        redirect_url?: string;
        message?: string;
      } | null;

      if (!response.ok || !data?.redirect_url) {
        setBuyState({
          kind: "error",
          packId,
          message:
            response.status === 422
              ? "That pack is not available. Please pick one of the listed packs."
              : "Checkout could not start. Please try again.",
        });
        return;
      }

      router.push(data.redirect_url);
    } catch {
      setBuyState({
        kind: "error",
        packId,
        message: "Could not reach the server. Please try again.",
      });
    }
  }

  function handleClose() {
    setBuyState({ kind: "idle" });
    onClose();
  }

  return createPortal(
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

        <div className="mt-4 flex flex-col gap-3" data-testid="token-packs-list">
          {loadState.kind === "loading" && (
            <p className="text-sm text-foreground/60" data-testid="token-packs-loading">
              Loading packs...
            </p>
          )}
          {loadState.kind === "loadError" && (
            <p className="text-sm text-red-600" data-testid="token-packs-load-error">
              Failed to load packs. Please close and reopen.
            </p>
          )}
          {loadState.kind === "loaded" && loadState.packs.length === 0 && (
            <p className="text-sm text-foreground/60" data-testid="token-packs-empty">
              No packs are available right now.
            </p>
          )}
          {loadState.kind === "loaded" &&
            loadState.packs.map((pack) => {
              const total = pack.credits + pack.bonus;
              return (
                <div
                  key={pack.id}
                  className="flex items-center justify-between rounded border border-black/10 px-4 py-3 dark:border-white/15"
                >
                  <div>
                    <p className="font-medium">
                      {pack.credits} credits
                      {pack.bonus > 0 ? ` + ${pack.bonus} bonus (${total} total)` : ""}
                    </p>
                    <p className="text-sm text-foreground/70">
                      ₹{pack.price_in_rupees.toLocaleString("en-IN")}
                    </p>
                  </div>

                  {buyState.kind === "error" && buyState.packId === pack.id ? (
                    <span className="text-sm text-red-600 dark:text-red-400">
                      {buyState.message}
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={buyState.kind === "buying"}
                      onClick={() => handleBuy(pack.id)}
                      data-testid={`pack-${pack.id}-buy`}
                      className="rounded bg-foreground px-3 py-1.5 text-sm font-medium text-background disabled:opacity-60"
                    >
                      {buyState.kind === "buying" && buyState.packId === pack.id
                        ? "Starting checkout…"
                        : "Buy"}
                    </button>
                  )}
                </div>
              );
            })}
        </div>
      </div>
    </div>,
    document.body,
  );
}
