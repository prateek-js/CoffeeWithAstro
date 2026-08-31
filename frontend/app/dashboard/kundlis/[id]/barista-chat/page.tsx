import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/auth";
import { ChatInterface } from "@/components/ai/ChatInterface";
import { prisma } from "@/lib/prisma";

interface BaristaChatPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Barista Chat page (plan.md Task 32): an async Server Component that only
 * handles the auth + ownership guard, mirroring the Daily Brew page's
 * existing pattern — session redirect, then a single collapsed `notFound()`
 * for both "kundli doesn't exist" and "belongs to someone else". All chat
 * interaction is delegated to `ChatInterface`, a client component that talks
 * to `/api/ai/chat` itself.
 */
export default async function BaristaChatPage({ params }: BaristaChatPageProps) {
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
        <h1 className="text-2xl font-semibold">
          Barista Chat — {kundli.name}
        </h1>
        <Link
          href={`/dashboard/kundlis/${kundli.id}`}
          className="text-sm underline underline-offset-4"
        >
          Back to kundli
        </Link>
      </div>

      <ChatInterface kundliId={kundli.id} />
    </div>
  );
}
