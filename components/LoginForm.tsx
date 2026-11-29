"use client";

import { useActionState } from "react";
import { signInWithPassword, type LoginState } from "@/app/login/actions";

const FIELD =
  "min-h-12 w-full rounded-xl border border-line bg-card px-3 text-base text-ink transition-colors placeholder:text-muted/70 hover:border-navy/40 focus:border-navy focus:outline-none";

/** Email, password and one button. No sign-up and no reset link: the account is made by the owner. */
export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(signInWithPassword, { error: null, email: "" });

  return (
    <form action={action} className="mt-6 flex flex-col gap-4" noValidate>
      <label className="flex flex-col gap-1">
        <span className="text-sm text-muted">Email</span>
        <input
          name="email"
          type="email"
          inputMode="email"
          autoComplete="username"
          defaultValue={state.email}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          aria-invalid={state.error ? true : undefined}
          className={FIELD}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm text-muted">Password</span>
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={state.error ? true : undefined}
          className={FIELD}
        />
      </label>

      {state.error ? (
        <p role="alert" className="rounded-xl bg-cancelled-bg px-3 py-2.5 text-sm text-cancelled-fg">
          {state.error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="min-h-12 w-full rounded-xl bg-teal px-4 text-base font-medium text-white transition-opacity hover:opacity-90 active:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
      >
        {pending ? "Signing in..." : "Sign in"}
      </button>
    </form>
  );
}
