import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/auth";
import { ChartTabs } from "@/components/chart/ChartTabs";
import { prisma } from "@/lib/prisma";
import { assertProfileAccess } from "@/lib/profile-guard";
import { SectionHeading } from "@/components/ui/SectionHeading";

interface ChartPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Chart display page: an async Server Component that only handles the
 * auth + ownership guard (mirroring `app/dashboard/kundlis/[id]/page.tsx`'s
 * existing pattern — session redirect, then a single collapsed
 * `notFound()` for both "kundli doesn't exist" and "belongs to someone
 * else", so a signed-in user can't distinguish the two by probing ids).
 * All chart data fetching and rendering is delegated to `ChartTabs`, a
 * client component that talks to `/api/chart/[id]` itself.
 */
export default async function ChartPage({ params }: ChartPageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  // TASK-055: astrologer-only surface (chart). A GENERAL-profile user is
  // redirected to the dashboard home.
  await assertProfileAccess(session.user.id, "/dashboard/kundlis/[id]/chart");

  const { id } = await params;
  const kundli = await prisma.kundli.findUnique({ where: { id } });

  if (!kundli || (kundli.userId !== session.user.id && session.user.role !== "ADMIN")) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6 p-8">
      <SectionHeading
        title={`${kundli.name}’s Chart`}
        action={
          <Link
            href={`/dashboard/kundlis/${kundli.id}`}
            className="text-sm underline underline-offset-4"
          >
            Back to kundli
          </Link>
        }
      />

      <ChartTabs kundliId={kundli.id} kundliName={kundli.name} />
    </div>
  );
}
