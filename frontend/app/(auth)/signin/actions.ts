"use server";

import { redirect } from "next/navigation";
import { signIn } from "@/auth";

const CALLBACK_SENTINEL_ORIGIN = "https://integration-signin.invalid";
const UNSAFE_CALLBACK_CHARACTERS = /[\\\u0000-\u001F]/;

function safeCallbackUrl(callbackUrl: string): string {
  if (
    !callbackUrl.startsWith("/") ||
    callbackUrl.startsWith("//") ||
    UNSAFE_CALLBACK_CHARACTERS.test(callbackUrl)
  ) {
    return "/dashboard";
  }

  try {
    const parsed = new URL(callbackUrl, `${CALLBACK_SENTINEL_ORIGIN}/`);
    return parsed.origin === CALLBACK_SENTINEL_ORIGIN ? callbackUrl : "/dashboard";
  } catch {
    return "/dashboard";
  }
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
