"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { findRole } from "@/lib/roles";
import { ROLE_COOKIE } from "@/lib/session";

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
