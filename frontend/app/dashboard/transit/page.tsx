import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { assertProfileAccess } from "@/lib/profile-guard";

/**
 * Moon Transit is a Birth Chart view (astrologer-only, TASK-055), so this
 * entry route enforces the profile gate before forwarding to the chart
 * page — otherwise it would bounce a GENERAL-profile user via the chart
 * page's own gate with a pointless extra hop.
 */
export default async function MoonTransitPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  await assertProfileAccess(session.user.id, "/dashboard/chart");
  redirect("/dashboard/chart?view=transit");
}

