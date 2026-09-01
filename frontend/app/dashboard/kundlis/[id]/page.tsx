import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/auth";
import { DeleteKundliButton } from "@/components/kundli/DeleteKundliButton";
import { ExportDossierButton } from "@/components/kundli/ExportDossierButton";
import { prisma } from "@/lib/prisma";

interface KundliDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function KundliDetailPage({
  params,
}: KundliDetailPageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  const { id } = await params;
  const kundli = await prisma.kundli.findUnique({ where: { id } });

  // Deliberate choice: unlike the API routes (which distinguish 404 missing
  // vs. 403 wrong-owner so API clients can tell the two apart), this page
  // collapses both cases to a single notFound() so a signed-in user browsing
  // to another user's kundli id never learns whether that id exists at all.
  if (!kundli || kundli.userId !== session.user.id) {
    notFound();
  }

  const dob = new Date(kundli.dateOfBirth);
  const formattedDob = Number.isNaN(dob.getTime())
    ? String(kundli.dateOfBirth)
    : dob.toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
        timeZone: "UTC",
      });

  return (
    <div className="flex flex-col gap-6 p-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{kundli.name}</h1>
        <div className="flex items-center gap-4">
          <Link
            href={`/dashboard/kundlis/${kundli.id}/edit`}
            className="text-sm underline underline-offset-4"
          >
            Edit
          </Link>
          <DeleteKundliButton kundliId={kundli.id} />
          <Link
            href="/dashboard/kundlis"
            className="text-sm underline underline-offset-4"
          >
            Back to list
          </Link>
        </div>
      </div>

      <dl className="grid max-w-md gap-2 text-sm">
        <div className="flex justify-between">
          <dt className="text-foreground/70">Date of birth</dt>
          <dd>{formattedDob}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-foreground/70">Time of birth</dt>
          <dd>{kundli.timeOfBirth}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-foreground/70">Place of birth</dt>
          <dd>{kundli.placeOfBirth}</dd>
        </div>
      </dl>

      <div className="flex gap-4">
        <Link
          href={`/dashboard/kundlis/${kundli.id}/chart`}
          className="w-fit rounded bg-foreground px-4 py-2 text-sm font-medium text-background"
        >
          View Chart
        </Link>
        <Link
          href={`/dashboard/kundlis/${kundli.id}/run-rules`}
          className="w-fit rounded border border-black/10 px-4 py-2 text-sm font-medium dark:border-white/15"
        >
          Run Rules
        </Link>
        <Link
          href={`/dashboard/kundlis/${kundli.id}/daily-brew`}
          className="w-fit rounded border border-black/10 px-4 py-2 text-sm font-medium dark:border-white/15"
        >
          Daily Brew
        </Link>
        <Link
          href={`/dashboard/kundlis/${kundli.id}/synastry`}
          className="w-fit rounded border border-black/10 px-4 py-2 text-sm font-medium dark:border-white/15"
        >
          Synastry
        </Link>
        <Link
          href={`/dashboard/kundlis/${kundli.id}/barista-chat`}
          className="w-fit rounded border border-black/10 px-4 py-2 text-sm font-medium dark:border-white/15"
        >
          Barista Chat
        </Link>
        <Link
          href={`/dashboard/kundlis/${kundli.id}/coffee-reader`}
          className="w-fit rounded border border-black/10 px-4 py-2 text-sm font-medium dark:border-white/15"
        >
          Coffee Reader
        </Link>
        <ExportDossierButton kundliId={kundli.id} />
      </div>
    </div>
  );
}
