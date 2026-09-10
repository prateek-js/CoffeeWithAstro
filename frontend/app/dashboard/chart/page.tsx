import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/auth";
import { ChartTabs } from "@/components/chart/ChartTabs";
import { prisma } from "@/lib/prisma";
import { getActiveKundliId } from "@/lib/active-kundli";
import { GlassCard } from "@/components/ui/GlassCard";
import { buttonVariants } from "@/components/ui/Button";
import { DeleteKundliButton } from "@/components/kundli/DeleteKundliButton";

export default async function FlatChartPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  const activeId = await getActiveKundliId();

  if (!activeId) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="font-serif text-3xl font-medium tracking-tight">Active Chart</h1>
        <GlassCard className="flex flex-col items-center justify-center p-12 text-center gap-4">
          <p className="text-foreground/70">You don't have an active birth chart selected.</p>
          <Link href="/dashboard/kundlis" className={buttonVariants()}>
            Select a Chart
          </Link>
        </GlassCard>
      </div>
    );
  }

  const kundli = await prisma.kundli.findUnique({ where: { id: activeId } });

  if (!kundli || kundli.userId !== session.user.id) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="font-serif text-3xl font-medium tracking-tight">Chart Error</h1>
        <GlassCard className="flex flex-col items-center justify-center p-12 text-center gap-4">
          <p className="text-foreground/70">The selected chart is no longer available.</p>
          <Link href="/dashboard/kundlis" className={buttonVariants()}>
            Select a Different Chart
          </Link>
        </GlassCard>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-serif text-3xl font-medium tracking-tight">{kundli.name}&rsquo;s Chart</h1>
          <p className="text-sm text-foreground/70">
            {new Date(kundli.dateOfBirth).toLocaleDateString()} at {kundli.timeOfBirth} • {kundli.placeOfBirth}
          </p>
        </div>
        <div className="flex items-center gap-4">
           <Link
            href={`/dashboard/kundlis/${kundli.id}/edit`}
            className="text-sm font-medium text-foreground/70 hover:text-foreground transition-colors"
          >
            Edit Profile
          </Link>
          <DeleteKundliButton kundliId={kundli.id} />
          <Link
            href="/dashboard/kundlis"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Change Chart
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-b border-border/50 pb-4">
        <Link
          href={`/dashboard/kundlis/${kundli.id}/daily-brew`}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Daily Brew
        </Link>
        <Link
          href={`/dashboard/kundlis/${kundli.id}/synastry`}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Synastry
        </Link>
        <Link
          href={`/dashboard/kundlis/${kundli.id}/run-rules`}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Run Rules
        </Link>
        <Link
          href={`/dashboard/kundlis/${kundli.id}/coffee-reader`}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Coffee Reader
        </Link>
      </div>

      <ChartTabs kundliId={kundli.id} />
    </div>
  );
}
