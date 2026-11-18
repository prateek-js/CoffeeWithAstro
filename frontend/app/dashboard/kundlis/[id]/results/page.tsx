import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/auth";
import { FeatureGate } from "@/components/feature-flags/FeatureGate";
import { ResultsView } from "@/components/rules/ResultsView";
import { prisma } from "@/lib/prisma";
import { assertProfileAccess } from "@/lib/profile-guard";
import { SectionHeading } from "@/components/ui/SectionHeading";

interface ResultsPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Evaluation results page: an async Server Component that only handles
 * the auth + ownership guard (same collapsed-404 pattern as
 * `app/dashboard/kundlis/[id]/chart/page.tsx` and `.../run-rules/page.tsx`).
 * Rendering is delegated to `ResultsView`, which reads the result stashed
 * in `sessionStorage` by `RunRulesForm` rather than re-fetching it.
 */
export default async function ResultsPage({ params }: ResultsPageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  // TASK-055: astrologer-only surface (results). A GENERAL-profile user is
  // redirected to the dashboard home.
  await assertProfileAccess(session.user.id, "/dashboard/kundlis/[id]/results");

  const { id } = await params;
  const kundli = await prisma.kundli.findUnique({ where: { id } });

  if (!kundli || (kundli.userId !== session.user.id && session.user.role !== "ADMIN")) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6 p-8">
      <SectionHeading
        title={`Results for ${kundli.name}`}
        action={
          <div className="flex gap-4">
            <Link
              href={`/dashboard/kundlis/${kundli.id}/run-rules`}
              className="text-sm underline underline-offset-4"
            >
              Run again
            </Link>
            <Link
              href={`/dashboard/kundlis/${kundli.id}`}
              className="text-sm underline underline-offset-4"
            >
              Back to kundli
            </Link>
          </div>
        }
      />

      <FeatureGate feature="rule_engine" title="The rules engine" whenHidden="notice">
        <ResultsView kundliId={kundli.id} />
      </FeatureGate>
    </div>
  );
}
