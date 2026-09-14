"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import { GlassCard } from "@/components/ui/GlassCard";
import { CosmicBrewLoader } from "@/components/ui/CosmicBrewLoader";

/**
 * Polls `GET /api/payments/[id]/status` (Task C) while a payment is
 * PENDING and renders the resolved SUCCEEDED/FAILED outcome — the shared
 * client-side half of the payment-gateway contract. Since the backend
 * resolves a payment lazily on read (flipping PENDING -> SUCCEEDED/FAILED
 * the moment its simulated delay elapses), simply polling this endpoint on
 * an interval is enough to observe that resolution; no webhook/callback
 * page is needed. When a real gateway replaces the simulation later, this
 * polling loop is unaffected — only the backend's resolution logic changes.
 */

const POLL_INTERVAL_MS = 1500;

interface PaymentStatusResponse {
  payment_id: string;
  status: "PENDING" | "SUCCEEDED" | "FAILED";
  kind: string;
  reference_id: string;
  amount_in_rupees: number;
}

type CheckoutState =
  | { kind: "loading" }
  | { kind: "pending" }
  | { kind: "succeeded"; payment: PaymentStatusResponse }
  | { kind: "failed"; payment: PaymentStatusResponse }
  | { kind: "error"; message: string };

export function CheckoutStatusClient({ paymentId }: { paymentId: string }) {
  const [state, setState] = useState<CheckoutState>({ kind: "loading" });
  const stoppedRef = useRef(false);

  useEffect(() => {
    stoppedRef.current = false;

    async function poll() {
      if (stoppedRef.current) return;
      try {
        const response = await fetch(`/api/payments/${paymentId}/status`);
        if (response.status === 404) {
          stoppedRef.current = true;
          setState({
            kind: "error",
            message: "We couldn't find that payment. It may not belong to your account.",
          });
          return;
        }
        if (!response.ok) {
          stoppedRef.current = true;
          setState({ kind: "error", message: "Something went wrong. Please try again." });
          return;
        }

        const data = (await response.json()) as PaymentStatusResponse;
        if (data.status === "SUCCEEDED") {
          stoppedRef.current = true;
          setState({ kind: "succeeded", payment: data });
        } else if (data.status === "FAILED") {
          stoppedRef.current = true;
          setState({ kind: "failed", payment: data });
        } else {
          setState({ kind: "pending" });
        }
      } catch {
        stoppedRef.current = true;
        setState({ kind: "error", message: "Could not reach the server. Please try again." });
      }
    }

    poll();
    const intervalId = setInterval(poll, POLL_INTERVAL_MS);
    return () => {
      stoppedRef.current = true;
      clearInterval(intervalId);
    };
  }, [paymentId]);

  if (state.kind === "loading" || state.kind === "pending") {
    return (
      <GlassCard className="w-full max-w-md" data-testid="checkout-pending">
        <CosmicBrewLoader
          title="Confirming your payment..."
          subtitle="Simulated checkout — no real payment is taken (coming in a later release)."
        />
      </GlassCard>
    );
  }

  if (state.kind === "succeeded") {
    return (
      <GlassCard className="w-full max-w-md text-center" glow data-testid="checkout-succeeded">
        <h2 className="font-serif text-lg font-semibold text-foreground">Payment successful</h2>
        <p className="mt-2 text-sm text-foreground/70">
          ₹{state.payment.amount_in_rupees.toLocaleString("en-IN")} paid. Your purchase is now active.
        </p>
        <Link
          href="/dashboard"
          className="mt-4 inline-block rounded bg-foreground px-4 py-2 text-sm font-medium text-background"
        >
          Go to dashboard
        </Link>
      </GlassCard>
    );
  }

  if (state.kind === "failed") {
    return (
      <GlassCard className="w-full max-w-md text-center" data-testid="checkout-failed">
        <h2 className="font-serif text-lg font-semibold text-foreground">Payment failed</h2>
        <p className="mt-2 text-sm text-foreground/70">
          Your payment could not be completed. No charge was applied.
        </p>
        <Link
          href="/dashboard/upgrade"
          className="mt-4 inline-block rounded bg-foreground px-4 py-2 text-sm font-medium text-background"
        >
          Try again
        </Link>
      </GlassCard>
    );
  }

  return (
    <GlassCard className="w-full max-w-md text-center" data-testid="checkout-error">
      <h2 className="font-serif text-lg font-semibold text-foreground">Something went wrong</h2>
      <p className="mt-2 text-sm text-foreground/70">{state.message}</p>
      <Link
        href="/dashboard"
        className="mt-4 inline-block rounded bg-foreground px-4 py-2 text-sm font-medium text-background"
      >
        Go to dashboard
      </Link>
    </GlassCard>
  );
}
