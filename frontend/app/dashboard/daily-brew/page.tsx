import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getActiveKundliId } from "@/lib/active-kundli";
import { DAILY_BREW_STAY_HREF } from "@/lib/dashboard-tabs";

/**
 * Target of the "Daily Brew" nav tab: sends the user to the Daily Brew page
 * of their active kundli (falling back to their most recent one, like the
 * dashboard home does). With no kundli at all, lands on the dashboard home,
 * which shows the create-your-first-chart onboarding.
 */
export default async function DailyBrewRedirectPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  const activeId = await getActiveKundliId();
  let kundli = activeId
    ? await prisma.kundli.findUnique({ where: { id: activeId } })
    : null;

  if (!kundli || kundli.userId !== session.user.id) {
    kundli = await prisma.kundli.findFirst({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
    });
  }

  if (!kundli) {
    redirect(DAILY_BREW_STAY_HREF);
  }

  redirect(`/dashboard/kundlis/${kundli.id}/daily-brew`);
}
