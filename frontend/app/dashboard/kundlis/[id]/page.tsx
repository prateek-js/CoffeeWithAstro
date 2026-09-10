import { notFound, redirect } from "next/navigation";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { setActiveKundli } from "@/lib/active-kundli";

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

  if (!kundli || kundli.userId !== session.user.id) {
    notFound();
  }

  // Set this as the globally active chart
  await setActiveKundli(kundli.id);

  // Redirect to the flattened chart view
  redirect("/dashboard/chart");
}
