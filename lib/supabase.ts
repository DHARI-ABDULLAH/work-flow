import { createBrowserClient, createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

const URL_NAME = "NEXT_PUBLIC_SUPABASE_URL";

/** The session cookie travels only over https on the live site. */
export const COOKIE_OPTIONS = { secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };
const KEY_NAME = "NEXT_PUBLIC_SUPABASE_ANON_KEY";

export type SupabaseResult =
  | { ok: true; client: SupabaseClient }
  | { ok: false; problem: string };

/** Removes spaces, line breaks and wrapping quotes left over from copy and paste. */
function clean(value: string | undefined): string {
  return (value ?? "").trim().replace(/^(["'])(.*)\1$/, "$2").trim();
}

function isSecretKey(key: string): boolean {
  if (key.startsWith("sb_secret_")) return true;
  if (!key.startsWith("eyJ")) return false;
  try {
    const part = (key.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(part));
    return payload.role === "service_role";
  } catch {
    return false;
  }
}

/**
 * Supabase client for the person who is signed in.
 *
 * The data is readable only by the signed-in ("authenticated") role, so every
 * read and every call must carry the session. The session lives in cookies:
 *  - in the browser one shared client reads it (one realtime connection too);
 *  - on the server the client reads it from the request cookies.
 *
 * Never throws. When the variables are missing or wrong it returns the problem
 * in plain words, so a page can show it instead of crashing. The message names
 * the variable but never contains its value.
 */
export async function getSupabase(): Promise<SupabaseResult> {
  if (typeof window !== "undefined") return getBrowserSupabase();

  const env = readEnv();
  if (!env.ok) return env;
  // Read the cookies outside the try: while a page is being prerendered Next.js stops it here
  // on purpose (the page needs the signed-in person), and that must not be caught.
  const { cookies } = await import("next/headers");
  const cookieStore = await cookies();
  // The session check reads the clock (token expiry): this render is for one request only.
  const { connection } = await import("next/server");
  await connection();
  try {
    return {
      ok: true,
      client: createServerClient(env.url, env.key, {
        cookieOptions: COOKIE_OPTIONS,
        cookies: {
          getAll: () => cookieStore.getAll(),
          setAll: (list) => {
            // A Server Component cannot set cookies. The proxy refreshes the session instead.
            try {
              for (const { name, value, options } of list) cookieStore.set(name, value, options);
            } catch {
              /* read-only context */
            }
          },
        },
      }),
    };
  } catch (error) {
    console.error("Supabase client could not be created:", error instanceof Error ? error.name : "error");
    return { ok: false, problem: `The Supabase client could not be created. Check ${URL_NAME} and ${KEY_NAME}.` };
  }
}

/** The one client of the browser (it follows the session cookies). */
export function getBrowserSupabase(): SupabaseResult {
  return (browserResult ??= createBrowser());
}

let browserResult: SupabaseResult | undefined;

function createBrowser(): SupabaseResult {
  const env = readEnv();
  if (!env.ok) return env;
  try {
    return { ok: true, client: createBrowserClient(env.url, env.key, { cookieOptions: COOKIE_OPTIONS }) };
  } catch (error) {
    console.error("Supabase client could not be created:", error instanceof Error ? error.name : "error");
    return { ok: false, problem: `The Supabase client could not be created. Check ${URL_NAME} and ${KEY_NAME}.` };
  }
}

/** The project URL and the public (anon) key, checked. Used by the client, the server and the proxy. */
export function readEnv(): { ok: true; url: string; key: string } | { ok: false; problem: string } {
  const rawUrl = clean(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = clean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

  if (!rawUrl && !key) return { ok: false, problem: `${URL_NAME} and ${KEY_NAME} are not set.` };
  if (!rawUrl) return { ok: false, problem: `${URL_NAME} is not set.` };
  if (!key) return { ok: false, problem: `${KEY_NAME} is not set.` };

  let url: URL | null = null;
  try {
    url = new URL(rawUrl);
  } catch {
    url = null;
  }
  if (!url || (url.protocol !== "https:" && url.protocol !== "http:")) {
    return {
      ok: false,
      problem: `${URL_NAME} is not a web address. It must be the Project URL and look like https://your-project-ref.supabase.co`,
    };
  }
  if (url.hostname === "supabase.com" || url.hostname.endsWith(".supabase.com")) {
    return {
      ok: false,
      problem: `${URL_NAME} is a Supabase dashboard address. It must be the Project URL and look like https://your-project-ref.supabase.co`,
    };
  }
  if (/[^\x21-\x7e]/.test(key)) {
    return {
      ok: false,
      problem: `${KEY_NAME} contains a space, a line break or another character that cannot be in a key. Copy the key again.`,
    };
  }
  if (isSecretKey(key)) {
    return {
      ok: false,
      problem: `${KEY_NAME} holds a secret (service role) key. Use the anon / publishable key instead.`,
    };
  }

  // Only the origin: a pasted path such as /rest/v1 would break every request.
  return { ok: true, url: url.origin, key };
}

type QueryError = { message?: string; code?: string; hint?: string | null };

/** Turns a failed query into one plain sentence that says what to do next. */
export function explainQueryError(error: QueryError | unknown): string {
  const { message = "", code = "" } = (error ?? {}) as QueryError;
  const text = `${code} ${message}`.toLowerCase();

  if (text.includes("fetch failed") || text.includes("enotfound") || text.includes("network")) {
    return `Supabase could not be reached. Check ${URL_NAME}.`;
  }
  if (text.includes("invalid api key") || text.includes("no api key") || text.includes("jwt") || code === "PGRST301") {
    return `Supabase rejected the key. Check ${KEY_NAME}.`;
  }
  if (code === "PGRST205" || code === "42P01" || text.includes("could not find the table")) {
    return "The Work Flow tables were not found. Run supabase/schema.sql, then supabase/seed.sql, in the Supabase SQL Editor.";
  }
  if (code === "42703" || code === "PGRST204" || /column .* does not exist/.test(text)) {
    return "The database is from an earlier phase. Run supabase/schema.sql, then supabase/seed.sql, in the Supabase SQL Editor.";
  }
  if (code === "42501" || text.includes("permission denied")) {
    return "The database refused the read. Run supabase/schema.sql again, then supabase/seed.sql.";
  }
  if (code === "PGRST106" || text.includes("schema must be one of")) {
    return "The public schema is not exposed. In Supabase open Project Settings > Data API and add public to the exposed schemas.";
  }
  return "The database could not be read.";
}

/** Short technical detail to show under the plain sentence. Never contains a key. */
export function errorDetail(error: QueryError | unknown): string | null {
  const { message, code } = (error ?? {}) as QueryError;
  if (!message && !code) return null;
  return [code, message].filter(Boolean).join(": ").slice(0, 200);
}
