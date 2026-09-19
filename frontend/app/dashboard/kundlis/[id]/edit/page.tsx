import { notFound, redirect } from "next/navigation";

import { auth } from "@/auth";
import { KundliForm } from "@/components/kundli/KundliForm";
import { prisma } from "@/lib/prisma";
import { SectionHeading } from "@/components/ui/SectionHeading";

interface EditKundliPageProps {
  params: Promise<{ id: string }>;
}

function toDateInputValue(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export default async function EditKundliPage({ params }: EditKundliPageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  const { id } = await params;
  const kundli = await prisma.kundli.findUnique({ where: { id } });

  // Deliberate choice: see app/dashboard/kundlis/[id]/page.tsx — pages
  // collapse missing-vs-wrong-owner to a single notFound(), unlike the API
  // routes which distinguish 404 from 403 for API clients.
  if (!kundli || (kundli.userId !== session.user.id && session.user.role !== "ADMIN")) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6 p-8">
      <SectionHeading title={`Edit ${kundli.name}`} />
      <KundliForm
        mode="edit"
        kundliId={kundli.id}
        initialValues={{
          name: kundli.name,
          dateOfBirth: toDateInputValue(new Date(kundli.dateOfBirth)),
          timeOfBirth: kundli.timeOfBirth,
          placeOfBirth: kundli.placeOfBirth,
        }}
      />
    </div>
  );
}
