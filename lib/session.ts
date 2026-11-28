import { cookies } from "next/headers";
import { findRole, type Role } from "./roles";

export const ROLE_COOKIE = "wf_role";

/** The role chosen on the sign-in screen, or null when nobody is signed in. */
export async function getRole(): Promise<Role | null> {
  const cookieStore = await cookies();
  return findRole(cookieStore.get(ROLE_COOKIE)?.value);
}
