import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { MoonTransitChart } from "@/components/chart/MoonTransitChart";
import { prisma } from "@/lib/prisma";
import { getActiveKundliId } from "@/lib/active-kundli";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { buttonVariants } from "@/components/ui/Button";

export default async function MoonTransitPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  // Find active Kundli or fallback to user's first Kundli
  let activeId = await getActiveKundliId();
  let kundli = activeId
    ? await prisma.kundli.findUnique({ where: { id: activeId } })
    : null;

  if (!kundli || kundli.userId !== session.user.id) {
    kundli = await prisma.kundli.findFirst({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <SectionHeading
        title={kundli ? `${kundli.name}’s Moon Transit` : "Live Vedic Moon Transit"}
        subtitle="Simulate and track Moon's motion across Circular Wheel, North Indian Diamond, and South Indian Grid charts with continuous motion or house jump."
        action={
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard/chart"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              ← Back to Birth Chart
            </Link>
          </div>
        }
      />

      <MoonTransitChart kundliId={kundli?.id} />
    </div>
  );
}
