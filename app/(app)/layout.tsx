import { Suspense } from "react";
import { AppHeader } from "@/components/AppHeader";
import { BottomNav } from "@/components/BottomNav";
import { NAV } from "@/lib/nav";
import { getRole } from "@/lib/session";
import { signOut } from "../actions";

/** Shell for signed-in pages: header, content, bottom navigation. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AppHeader>
        <Suspense fallback={null}>
          <SignedInAs />
        </Suspense>
      </AppHeader>
      <main className="flex flex-1 flex-col gap-4 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))]">
        {children}
      </main>
      <Suspense fallback={null}>
        <RoleNav />
      </Suspense>
    </>
  );
}

/** Header: the role by name, and a way back to the sign-in screen. */
async function SignedInAs() {
  const role = await getRole();
  if (!role) return null;
  return (
    <form action={signOut} className="flex items-center gap-3">
      <span className="text-sm">{role.name}</span>
      <button
        type="submit"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/50 px-3.5 text-sm font-medium whitespace-nowrap text-white transition-colors hover:bg-white/10 active:bg-white/15"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          className="size-4 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 7h11M12 4l3 3-3 3" />
          <path d="M16 13H5M8 10l-3 3 3 3" />
        </svg>
        Switch role
      </button>
    </form>
  );
}

async function RoleNav() {
  const role = await getRole();
  if (!role) return null;
  return <BottomNav items={NAV[role.id]} />;
}
