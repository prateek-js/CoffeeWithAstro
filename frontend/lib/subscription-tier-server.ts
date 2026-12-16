import { prisma } from "@/lib/prisma";

export type UserTier = "FREE" | "PREMIUM";

/** Mirrors the existing backend tier rule; expiry enforcement is a separate product decision. */
export async function getUserTier(userId: string, role: string): Promise<UserTier> {
  if (role === "ADMIN") return "PREMIUM";
  const subscription = await prisma.subscription.findUnique({ where: { userId } });
  return subscription?.tier === "PREMIUM" ? "PREMIUM" : "FREE";
}
