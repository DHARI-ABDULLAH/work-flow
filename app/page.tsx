import { AppHeader } from "@/components/AppHeader";
import { ROLES } from "@/lib/roles";
import { signIn } from "./actions";

export default function SignInPage() {
  return (
    <>
      <AppHeader />
      <main className="flex flex-1 flex-col px-4 pt-8 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <h1 className="text-2xl font-semibold text-navy">Sign in</h1>
        <p className="mt-1 text-base text-muted">Choose your role to continue.</p>

        <form action={signIn} className="mt-6 flex flex-col gap-3">
          {ROLES.map((role) => (
            <button
              key={role.id}
              type="submit"
              name="role"
              value={role.id}
              className="flex min-h-20 w-full items-center justify-between gap-4 rounded-xl border border-line bg-card px-4 py-4 text-left shadow-sm transition active:scale-[0.99] active:bg-page"
            >
              <span className="flex flex-col">
                <span className="text-lg font-semibold text-navy">{role.name}</span>
                <span className="text-sm font-medium text-ink">{role.department}</span>
                <span className="mt-0.5 text-sm text-muted">{role.summary}</span>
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

        <p className="mt-auto pt-8 text-center text-sm text-muted">
          Demo data. Not real plant data.
        </p>
      </main>
    </>
  );
}
