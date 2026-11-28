import { AppHeader } from "@/components/AppHeader";
import { ResetDemo } from "@/components/ResetDemo";
import { ROLES } from "@/lib/roles";
import { signIn } from "./actions";

export default function SignInPage() {
  return (
    <>
      <AppHeader />
      <main className="flex flex-1 flex-col px-4 pt-8 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <h1 className="text-2xl font-medium text-navy">Sign in</h1>
        <p className="mt-1 text-base text-muted">Choose your role to continue.</p>

        <form action={signIn} className="mt-6 flex flex-col gap-3">
          {ROLES.map((role) => (
            <button
              key={role.id}
              type="submit"
              name="role"
              value={role.id}
              className="flex min-h-20 w-full items-center justify-between gap-4 rounded-2xl border border-line bg-card p-4 text-left transition-colors active:bg-page"
            >
              <span className="flex flex-col">
                <span className="text-lg font-medium text-navy">{role.name}</span>
                <span className="text-sm text-ink">{role.department}</span>
                <span className="mt-1 text-sm text-muted">{role.summary}</span>
              </span>
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                className="size-5 shrink-0 text-muted"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M7.5 4.5 13 10l-5.5 5.5" />
              </svg>
            </button>
          ))}
        </form>

        <div className="mt-auto pt-8">
          <ResetDemo />
          <p className="text-center text-sm text-muted">Demo data. Not real plant data.</p>
        </div>
      </main>
    </>
  );
}
