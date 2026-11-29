import "server-only";
import { cache } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabase } from "./supabase";

/**
 * The signed-in user, checked with Supabase Auth (the token is verified by the
 * Auth server, not just read from the cookie). Null when nobody is signed in or
 * the session has expired. Asked once per request.
 */
export const getUser = cache(async (): Promise<User | null> => {
  const supabase = await getSupabase();
  if (!supabase.ok) return null;
  try {
    const { data, error } = await supabase.client.auth.getUser();
    return error ? null : data.user;
  } catch {
    return null;
  }
});
