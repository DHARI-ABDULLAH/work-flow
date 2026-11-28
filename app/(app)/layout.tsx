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
    <form action={signOut} className="flex items-center gap-1">
      <span className="text-sm">{role.name}</span>
      <button
        type="submit"
        className="min-h-11 rounded-lg px-2 text-sm text-white/70 transition-colors active:text-white"
      >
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
