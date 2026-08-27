import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { KundliCard } from "@/components/kundli/KundliCard";
import { buttonVariants } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { prisma } from "@/lib/prisma";

export default async function KundliListPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  const kundlis = await prisma.kundli.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="flex flex-col gap-6 p-8">
      <SectionHeading
        title="Your kundlis"
        action={
          <Link href="/dashboard/kundlis/new" className={buttonVariants()}>
            New kundli
          </Link>
        }
      />

      {kundlis.length === 0 ? (
        <p className="text-sm text-foreground/70">
          You haven&apos;t created any kundlis yet.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {kundlis.map((kundli) => (
            <KundliCard key={kundli.id} kundli={kundli} />
          ))}
        </div>
      )}
    </div>
  );
}
