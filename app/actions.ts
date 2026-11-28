"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { findRole } from "@/lib/roles";
import { ROLE_COOKIE } from "@/lib/session";
import { getSupabase } from "@/lib/supabase";

/** Sign in: remember the chosen role. No passwords. */
export async function signIn(formData: FormData) {
  const role = findRole(String(formData.get("role") ?? ""));
  if (!role) redirect("/");

  const cookieStore = await cookies();
  cookieStore.set(ROLE_COOKIE, role.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect("/work");
}

/** Back to the sign-in screen to choose another role. */
export async function signOut() {
  const cookieStore = await cookies();
  cookieStore.delete(ROLE_COOKIE);
  redirect("/");
}

export type ResetResult = { ok: true } | { ok: false; message: string };

/**
 * Puts all demo data back to its starting state: requests, history, stock and
 * the running status of every unit. The database function reset_demo() does it.
 */
export async function resetDemo(): Promise<ResetResult> {
  const supabase = getSupabase();
  if (!supabase.ok) return { ok: false, message: `Database not connected. ${supabase.problem}` };

  try {
    const { error } = await supabase.client.rpc("reset_demo");
    if (!error) return { ok: true };

    console.error("Work Flow: reset demo failed:", error.code, error.message);
    if (error.code === "42501" || /permission denied/i.test(error.message ?? "")) {
      return {
        ok: false,
        message: "The database does not allow Reset demo yet. Run supabase/seed.sql once in the Supabase SQL Editor.",
      };
    }
    if (error.code === "PGRST202" || /could not find the function/i.test(error.message ?? "")) {
      return {
        ok: false,
        message:
          "The database has no demo data yet. Run supabase/schema.sql, then supabase/seed.sql, in the Supabase SQL Editor.",
      };
    }
    return { ok: false, message: "The demo data could not be reset. Try again." };
  } catch (error) {
    console.error("Work Flow: reset demo threw:", error instanceof Error ? error.name : "Error");
    return { ok: false, message: "The database could not be reached. Try again." };
  }
}
