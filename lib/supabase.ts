import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Supabase client built from the public environment variables.
 * Returns null when they are not set, so pages can say so instead of crashing.
 */
export function getSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, { auth: { persistSession: false } });
}
