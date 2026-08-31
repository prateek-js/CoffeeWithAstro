import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/auth";
import { PredictionView } from "@/components/predictions/PredictionView";
import { prisma } from "@/lib/prisma";

interface PredictionsPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Prediction Engine page (plan.md Task 33): an async Server Component that
 * only handles the auth + ownership guard, mirroring the Barista Chat and
 * Synastry pages' existing pattern — session redirect, then a single
 * collapsed `notFound()` for both "kundli doesn't exist" and "belongs to
 * someone else". All prediction interaction is delegated to
 * `PredictionView`, a client component that talks to `/api/prediction`
 * itself.
 */
export default async function PredictionsPage({ params }: PredictionsPageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  const { id } = await params;
  const kundli = await prisma.kundli.findUnique({ where: { id } });

  if (!kundli || kundli.userId !== session.user.id) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6 p-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">
          Predictions — {kundli.name}
        </h1>
        <Link
          href={`/dashboard/kundlis/${kundli.id}`}
          className="text-sm underline underline-offset-4"
        >
          Back to kundli
        </Link>
      </div>

      <PredictionView kundliId={kundli.id} />
    </div>
  );
}
