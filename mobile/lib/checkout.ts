import {
  ApiError,
  getPaymentStatus,
  initiatePayment,
  type PaymentKind,
  type PaymentStatusData,
} from "@/lib/api";

export const PAYMENT_POLL_INTERVAL_MS = 1500;
export const PAYMENT_POLL_MAX_ATTEMPTS = 20;

export interface CheckoutResult {
  paymentId: string;
  /** PENDING means polling gave up; the payment may still resolve. */
  status: PaymentStatusData["status"];
  amountInRupees: number;
}

interface CheckoutDeps {
  sleep?: (ms: number) => Promise<void>;
  /** Stop polling early (screen unmounted). */
  isCancelled?: () => boolean;
}

/**
 * Buys a plan or credit pack the same way web does: initiate a payment, then
 * poll its status until it leaves PENDING. Poll errors are retried; if the
 * attempts run out the result is returned as PENDING rather than thrown, so
 * the caller can say "still processing" instead of "failed".
 */
export async function checkout(
  token: string,
  input: { kind: PaymentKind; referenceId: string; discountCode?: string },
  deps: CheckoutDeps = {},
): Promise<CheckoutResult> {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const initiated = await initiatePayment(token, input);
  const result = (status: CheckoutResult["status"]): CheckoutResult => ({
    paymentId: initiated.payment_id,
    status,
    amountInRupees: initiated.amount_in_rupees,
  });
  if (initiated.status !== "PENDING") return result(initiated.status);

  for (let attempt = 0; attempt < PAYMENT_POLL_MAX_ATTEMPTS; attempt++) {
    await sleep(PAYMENT_POLL_INTERVAL_MS);
    if (deps.isCancelled?.()) return result("PENDING");
    try {
      const { status } = await getPaymentStatus(token, initiated.payment_id);
      if (status !== "PENDING") return result(status);
    } catch (error) {
      // A missing/not-owned payment will not recover; anything else might.
      if (error instanceof ApiError && error.status === 404) throw error;
    }
  }
  return result("PENDING");
}

function detailOf(body: unknown): { error?: string; message?: string } | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  const inner = record.detail && typeof record.detail === "object" ? (record.detail as Record<string, unknown>) : record;
  return {
    error: typeof inner.error === "string" ? inner.error : undefined,
    message: typeof inner.message === "string" ? inner.message : undefined,
  };
}

/** User-facing text for a failed `checkout` call. */
export function checkoutErrorMessage(error: unknown, what: string): string {
  if (error instanceof ApiError) {
    const detail = detailOf(error.body);
    if (error.status === 422 && detail?.error === "invalid_discount_code") {
      return detail.message ?? "That discount code isn't valid.";
    }
    if (error.status === 422) return `Unknown ${what}.`;
    if (error.status === 404) return "We couldn't find that payment. Please try again.";
  }
  return "Couldn't start checkout. Please try again.";
}
