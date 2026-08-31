import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/auth";
import { DailyBrewView } from "@/components/daily-brew/DailyBrewView";
import { prisma } from "@/lib/prisma";

interface DailyBrewPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Daily Brew page (plan.md Task 29): an async Server Component that only
 * handles the auth + ownership guard, mirroring
 * `app/dashboard/kundlis/[id]/chart/page.tsx`'s existing pattern — session
 * redirect, then a single collapsed `notFound()` for both "kundli doesn't
 * exist" and "belongs to someone else". All data fetching and rendering is
 * delegated to `DailyBrewView`, a client component that talks to
 * `/api/daily-brew/[id]` itself.
 */
export default async function DailyBrewPage({ params }: DailyBrewPageProps) {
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
        <h1 className="text-2xl font-semibold">{kundli.name}&rsquo;s Daily Brew</h1>
        <Link
          href={`/dashboard/kundlis/${kundli.id}`}
          className="text-sm underline underline-offset-4"
        >
          Back to kundli
        </Link>
      </div>

      <DailyBrewView kundliId={kundli.id} />
    </div>
  );
}
