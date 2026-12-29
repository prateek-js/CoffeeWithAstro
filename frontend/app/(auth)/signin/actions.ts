"use server";

import { redirect } from "next/navigation";
import { signIn } from "@/auth";

function safeCallbackUrl(callbackUrl: string): string {
  return callbackUrl.startsWith("/") &&
    !callbackUrl.startsWith("//") &&
    !callbackUrl.startsWith("/\\")
    ? callbackUrl
    : "/dashboard";
}

export async function integrationSignInAction(
  callbackUrl: string,
  formData: FormData,
): Promise<void> {
  const redirectTo = safeCallbackUrl(callbackUrl);
  const login = formData.get("login");
  const password = formData.get("password");

  try {
    await signIn("credentials", {
      login: typeof login === "string" ? login : "",
      password: typeof password === "string" ? password : "",
      redirectTo,
      redirect: false,
    });
  } catch {
    throw new Error("Invalid integration credentials.");
  }

  redirect(redirectTo);
}
