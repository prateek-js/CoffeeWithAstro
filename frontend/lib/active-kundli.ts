"use server";

import { cookies } from "next/headers";

const ACTIVE_KUNDLI_COOKIE = "coffeewithastro:active_kundli";

export async function setActiveKundli(kundliId: string) {
  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_KUNDLI_COOKIE, kundliId, {
    path: "/",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365, // 1 year
  });
}

export async function getActiveKundliId(): Promise<string | null> {
  const cookieStore = await cookies();
  const cookie = cookieStore.get(ACTIVE_KUNDLI_COOKIE);
  return cookie?.value ?? null;
}

export async function clearActiveKundli() {
  const cookieStore = await cookies();
  cookieStore.delete(ACTIVE_KUNDLI_COOKIE);
}
