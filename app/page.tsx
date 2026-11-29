import { Suspense } from "react";
import { redirect } from "next/navigation";
import { BrandHeader } from "@/components/BrandHeader";
import { Skeleton } from "@/components/Card";
import { SignOutButton } from "@/components/SiteHeader";
import { getUser } from "@/lib/auth";
import { Chevron } from "@/components/Chevron";
import { ResetDemo } from "@/components/ResetDemo";
import { RoleIcon } from "@/components/RoleIcon";
import { CONTAINER } from "@/components/layout";
import { ROLES } from "@/lib/roles";
import { signIn, signOut } from "./actions";

/** The role screen: where a signed-in person chooses Operator, Engineer or Store Keeper. */
export default function RolePage() {
  return (
    <Suspense fallback={<RoleFallback />}>
      <RoleScreen />
    </Suspense>
  );
}

function RoleFallback() {
  return (
    <>
      <BrandHeader />
      <main className={`${CONTAINER} flex flex-1 flex-col py-10 md:py-16`}>
        <div role="status" aria-label="Loading" className="mx-auto w-full max-w-4xl">
          <Skeleton className="mx-auto h-10 w-56" />
          <div className="mt-14 grid gap-3 md:grid-cols-3 md:gap-5">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-24 rounded-2xl md:h-56" />
            ))}
          </div>
        </div>
      </main>
    </>
  );
}

async function RoleScreen() {
  // Checked here too, not only in the proxy: no role cards without a signed-in session.
  if (!(await getUser())) redirect("/login");

  return (
    <>
      <BrandHeader>
        <form action={signOut}>
          <SignOutButton />
        </form>
      </BrandHeader>
      <main className={`${CONTAINER} flex flex-1 flex-col py-10 md:py-16`}>
        <div className="text-center">
          <h1 className="text-3xl font-semibold tracking-tight text-navy md:text-5xl">Work Flow</h1>
          <p className="mx-auto mt-3 max-w-md text-base text-balance text-muted md:text-lg">
            One place for requests, spare parts and equipment
          </p>
        </div>

        <form action={signIn} className="mx-auto mt-10 w-full max-w-4xl md:mt-14">
          <h2 className="text-center text-xl font-medium text-navy">Sign in</h2>
          <p className="mt-1 text-center text-base text-muted">Choose your role to continue.</p>

          <div className="mt-6 grid gap-3 md:grid-cols-3 md:gap-5">
            {ROLES.map((role) => (
              <button
                key={role.id}
                type="submit"
                name="role"
                value={role.id}
                className="flex min-h-24 w-full items-center gap-4 rounded-2xl border border-line bg-card p-5 text-left transition-colors hover:border-navy/40 hover:bg-page active:bg-page focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy md:min-h-56 md:flex-col md:items-start md:gap-5 md:p-6"
              >
                <RoleIcon role={role.id} />
                <span className="flex min-w-0 flex-1 flex-col md:flex-none">
                  <span className="text-lg font-medium text-navy">{role.name}</span>
                  <span className="text-sm text-ink">{role.department}</span>
                  <span className="mt-1 text-sm text-muted">{role.summary}</span>
                </span>
                <span className="md:mt-auto md:self-end">
                  <Chevron />
                </span>
              </button>
            ))}
          </div>
        </form>

        <div className="mt-auto flex justify-center pt-10">
          <ResetDemo />
        </div>
      </main>
    </>
  );
}
