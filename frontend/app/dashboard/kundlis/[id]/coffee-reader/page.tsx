import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/auth";
import { FeatureGate } from "@/components/feature-flags/FeatureGate";
import { CoffeeReaderView } from "@/components/coffee/CoffeeReaderView";
import { prisma } from "@/lib/prisma";
import { assertProfileAccess } from "@/lib/profile-guard";
import { SectionHeading } from "@/components/ui/SectionHeading";

interface CoffeeReaderPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Coffee Cup Reader page (plan.md Task 35): an async Server Component that
 * only handles the auth + ownership guard, mirroring the Barista Chat and
 * Predictions pages' existing pattern — session redirect, then a single
 * collapsed `notFound()` for both "kundli doesn't exist" and "belongs to
 * someone else". All upload and reading interaction is delegated to
 * `CoffeeReaderView`, a client component that talks to
 * `/api/coffee-reading` itself.
 */
export default async function CoffeeReaderPage({
  params,
}: CoffeeReaderPageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  // TASK-055: astrologer-only surface (coffee-reader). A GENERAL-profile user is
  // redirected to the dashboard home.
  await assertProfileAccess(session.user.id, "/dashboard/kundlis/[id]/coffee-reader");

  const { id } = await params;
  const kundli = await prisma.kundli.findUnique({ where: { id } });

  if (!kundli || (kundli.userId !== session.user.id && session.user.role !== "ADMIN")) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6 p-8">
      <SectionHeading
        title={`Coffee Cup Reader — ${kundli.name}`}
        action={
          <Link
            href={`/dashboard/kundlis/${kundli.id}`}
            className="text-sm underline underline-offset-4"
          >
            Back to kundli
          </Link>
        }
      />

      <FeatureGate feature="coffee_reader" title="Coffee Cup Reader" whenHidden="notice">
        <CoffeeReaderView kundliId={kundli.id} />
      </FeatureGate>
    </div>
  );
}
