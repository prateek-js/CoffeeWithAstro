import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/auth";
import { FeatureGate } from "@/components/feature-flags/FeatureGate";
import { RunRulesForm } from "@/components/rules/RunRulesForm";
import { prisma } from "@/lib/prisma";
import { assertProfileAccess } from "@/lib/profile-guard";
import { SectionHeading } from "@/components/ui/SectionHeading";

interface RunRulesPageProps {
  params: Promise<{ id: string }>;
}

/**
 * "Run Rules" page: an async Server Component that only handles the auth +
 * ownership guard (mirroring `app/dashboard/kundlis/[id]/chart/page.tsx`'s
 * existing pattern — session redirect, then a single collapsed
 * `notFound()` for both "kundli doesn't exist" and "belongs to someone
 * else"). All interactivity (divisional chart selection, submitting
 * `POST /api/evaluate`) is delegated to `RunRulesForm`.
 */
export default async function RunRulesPage({ params }: RunRulesPageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  // TASK-055: astrologer-only surface (run-rules). A GENERAL-profile user is
  // redirected to the dashboard home.
  await assertProfileAccess(session.user.id, "/dashboard/kundlis/[id]/run-rules");

  const { id } = await params;
  const kundli = await prisma.kundli.findUnique({ where: { id } });

  if (!kundli || (kundli.userId !== session.user.id && session.user.role !== "ADMIN")) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6 p-8">
      <SectionHeading
        title={`Run rules for ${kundli.name}`}
        action={
          <Link
            href={`/dashboard/kundlis/${kundli.id}`}
            className="text-sm underline underline-offset-4"
          >
            Back to kundli
          </Link>
        }
      />

      <FeatureGate feature="rule_engine" title="The rules engine" whenHidden="notice">
        <RunRulesForm kundliId={kundli.id} />
      </FeatureGate>
    </div>
  );
}
