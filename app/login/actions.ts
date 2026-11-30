"use server";

import { AuthError } from "next-auth";
import { signIn } from "@/lib/auth";
import { DEMO_PASSWORD, DEMO_USERS, isDemoMode } from "@/lib/demo";

export type LoginState = { error?: string } | undefined;

function safeRedirect(to: FormDataEntryValue | null) {
  const s = typeof to === "string" ? to : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/projects";
}

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  try {
    await signIn("credentials", {
      email: formData.get("email"),
      password: formData.get("password"),
      redirectTo: safeRedirect(formData.get("callbackUrl")),
    });
  } catch (err) {
    if (err instanceof AuthError) return { error: "That email and password don't match an account." };
    throw err; // NEXT_REDIRECT must propagate
  }
}

/** "Try the demo": signs in as the demo admin (only when DEMO_MODE=true). */
export async function demoLoginAction(formData?: FormData): Promise<void> {
  if (!isDemoMode()) throw new Error("Demo mode is disabled.");
  const key = (formData?.get("user") as string | null) ?? "asha";
  const user = DEMO_USERS.find((u) => u.key === key) ?? DEMO_USERS[0]!;
  await signIn("credentials", { email: user.email, password: DEMO_PASSWORD, redirectTo: "/projects" });
}
