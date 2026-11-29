"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ROLE_COOKIE } from "@/lib/session";
import { getSupabase } from "@/lib/supabase";

/** The message to show, and the email to keep in the field (never the password). */
export type LoginState = { error: string | null; email: string };

/**
 * Signs in with the shared account (Supabase Auth, email and password). The
 * password is read here, sent to Supabase and forgotten: it is never stored,
 * logged or put in a link.
 */
export async function signInWithPassword(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and your password.", email };

  const supabase = await getSupabase();
  if (!supabase.ok) return { error: "Sign-in is not available because the database is not connected.", email };

  const { error } = await supabase.client.auth.signInWithPassword({ email, password });
  if (error) {
    console.error("Work Flow: sign-in failed:", error.code ?? error.name, error.status ?? "");
    if (error.status === 429 || error.code === "over_request_rate_limit") {
      return { error: "Too many attempts. Wait a minute and try again.", email };
    }
    if (error.status === 400 || error.status === 401 || error.code === "invalid_credentials") {
      return { error: "Wrong email or password. Check them and try again.", email };
    }
    return { error: "Sign-in did not work. Check the connection and try again.", email };
  }

  // After signing in the person chooses a role again.
  (await cookies()).delete(ROLE_COOKIE);
  redirect("/");
}
