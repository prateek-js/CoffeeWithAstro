/**
 * Simulated checkout/poll page (Task C).
 *
 * `POST /api/payments/initiate` redirects the client here
 * (`redirect_url: "/checkout/{id}"`) with a PENDING payment already
 * created. This page never talks to Prisma for ownership — the payment's
 * `resolvesAt` delay and per-user ownership are both enforced entirely by
 * the backend's `GET /payments/{id}/status` (404 for a missing OR
 * not-owned payment_id), so the server component here only needs a signed-in
 * session before handing the id to the polling client component.
 */
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { CheckoutStatusClient } from "./CheckoutStatusClient";

interface CheckoutPageProps {
  params: Promise<{ id: string }>;
}

export default async function CheckoutPage({ params }: CheckoutPageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  const { id } = await params;

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center p-8">
      <CheckoutStatusClient paymentId={id} />
    </div>
  );
}
