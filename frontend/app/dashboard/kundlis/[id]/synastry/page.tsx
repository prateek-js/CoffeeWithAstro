import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/auth";
import { SynastryView } from "@/components/synastry/SynastryView";
import { prisma } from "@/lib/prisma";

interface SynastryPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Synastry page (plan.md Task 29): an async Server Component that only
 * handles the auth + ownership guard, mirroring
 * `app/dashboard/kundlis/[id]/chart/page.tsx`'s existing pattern — session
 * redirect, then a single collapsed `notFound()` for both "kundli doesn't
 * exist" and "belongs to someone else". All data fetching and rendering
 * (partner list + compatibility computation) is delegated to
 * `SynastryView`, a client component that talks to `/api/kundli` and
 * `/api/synastry` itself.
 */
export default async function SynastryPage({ params }: SynastryPageProps) {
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
        <h1 className="text-2xl font-semibold">{kundli.name}&rsquo;s Synastry</h1>
        <Link
          href={`/dashboard/kundlis/${kundli.id}`}
          className="text-sm underline underline-offset-4"
        >
          Back to kundli
        </Link>
      </div>

      <SynastryView kundliId={kundli.id} />
    </div>
  );
}
