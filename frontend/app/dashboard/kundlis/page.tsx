import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { KundliCard } from "@/components/kundli/KundliCard";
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
    <div className="flex min-h-screen flex-col gap-6 p-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Your kundlis</h1>
        <Link
          href="/dashboard/kundlis/new"
          className="rounded bg-foreground px-4 py-2 text-sm font-medium text-background"
        >
          New kundli
        </Link>
      </div>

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
