import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/auth";
import { RunRulesForm } from "@/components/rules/RunRulesForm";
import { prisma } from "@/lib/prisma";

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

  const { id } = await params;
  const kundli = await prisma.kundli.findUnique({ where: { id } });

  if (!kundli || kundli.userId !== session.user.id) {
    notFound();
  }

  return (
    <div className="flex min-h-screen flex-col gap-6 p-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Run rules for {kundli.name}</h1>
        <Link
          href={`/dashboard/kundlis/${kundli.id}`}
          className="text-sm underline underline-offset-4"
        >
          Back to kundli
        </Link>
      </div>

      <RunRulesForm kundliId={kundli.id} />
    </div>
  );
}
