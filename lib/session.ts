import { cookies } from "next/headers";
import { getUser } from "./auth";
import { findRole, type Role } from "./roles";

export const ROLE_COOKIE = "wf_role";

/**
 * The role chosen on the role screen, or null when there is none. Also null when
 * nobody is signed in: a role is only valid inside a signed-in session.
 */
export async function getRole(): Promise<Role | null> {
  if (!(await getUser())) return null;
  const cookieStore = await cookies();
  return findRole(cookieStore.get(ROLE_COOKIE)?.value);
}
