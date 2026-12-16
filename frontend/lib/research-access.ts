import { loadFeatureModes } from "@/lib/feature-flags-server";
import { prisma } from "@/lib/prisma";
import { resolveSession } from "@/lib/resolve-session";
import { getUserTier } from "@/lib/subscription-tier-server";
import { defaultProfileFor } from "@/lib/user-profile";

export type ResearchAccessLevel = "browse" | "count" | "publish";
export type ResearchDenial = "unauthorized" | "astrologer_profile_required" | "premium_required" | "feature_disabled";
export type ResearchAccess =
  | { ok: true; userId: string; role: string }
  | { ok: false; status: 401 | 403; reason: ResearchDenial };

const denied = (status: 401 | 403, reason: ResearchDenial): ResearchAccess => ({
  ok: false,
  status,
  reason,
});

export async function resolveResearchAccess(
  request: Request,
  level: ResearchAccessLevel,
): Promise<ResearchAccess> {
  const session = await resolveSession(request);
  const userId = session?.user?.id;
  const role = session?.user?.role;
  if (!userId || !role) return denied(401, "unauthorized");

  const featureModes = await loadFeatureModes();
  if (featureModes.research_lab !== "PREMIUM") return denied(403, "feature_disabled");

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { profileType: true },
  });
  if (!user) return denied(401, "unauthorized");
  if (defaultProfileFor(user.profileType) !== "ASTROLOGER") {
    return denied(403, "astrologer_profile_required");
  }

  if (level === "browse" && await getUserTier(userId, role) !== "PREMIUM") {
    return denied(403, "premium_required");
  }
  return { ok: true, userId, role };
}
