import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_OPTIONS, readEnv } from "@/lib/supabase";

/**
 * Runs before every page and route (Next.js 16 calls this file "proxy"; it is
 * the old "middleware"). Nobody gets past it without a signed-in Supabase
 * session, except to the /login page. It also keeps the session fresh.
 *
 * Pages and routes check the session again on the server, and the database only
 * answers the signed-in role, so this is one layer of three, not the only one.
 */
export async function proxy(request: NextRequest) {
  const env = readEnv();
  // Not configured: let the page explain it ("Database not connected") instead of looping.
  if (!env.ok) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(env.url, env.key, {
    cookieOptions: COOKIE_OPTIONS,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });

  let signedIn = false;
  try {
    const { data, error } = await supabase.auth.getUser();
    signedIn = !error && data.user !== null;
  } catch {
    signedIn = false;
  }

  const { pathname } = request.nextUrl;
  const onLogin = pathname === "/login";

  if (!signedIn && !onLogin) {
    // The AI route answers with an error a program can read; pages send the person to /login.
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ ok: false, message: "You are signed out. Sign in again." }, { status: 401 });
    }
    const redirect = NextResponse.redirect(new URL("/login", request.url));
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }
  if (signedIn && onLogin) {
    const redirect = NextResponse.redirect(new URL("/", request.url));
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }
  return response;
}

export const config = {
  matcher: [
    // Everything except the framework's files, the manifest and the app icons
    // (a browser fetches those without cookies).
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icon.png|apple-icon.png|icon-.*\\.png).*)",
  ],
};
