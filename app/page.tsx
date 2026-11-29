import Image from "next/image";
import { BrandHeader } from "@/components/BrandHeader";
import { Chevron } from "@/components/Chevron";
import { ResetDemo } from "@/components/ResetDemo";
import { RoleIcon } from "@/components/RoleIcon";
import { ROLES } from "@/lib/roles";
import { signIn } from "./actions";

export default function SignInPage() {
  return (
    <>
      <BrandHeader />
      <main className="flex flex-1 flex-col px-4 pt-10 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <Image
          src="/kgoc-logo.png"
          alt="Kuwait Gulf Oil Company"
          width={280}
          height={84}
          priority
          unoptimized
          className="mx-auto h-auto w-[180px]"
        />

        <p className="mt-6 text-center text-[22px] leading-tight font-semibold text-navy">Work Flow</p>
        <p className="mx-auto mt-2 max-w-sm text-center text-sm text-balance text-muted">
          One place for requests, spare parts and equipment
        </p>

        <h1 className="mt-10 text-2xl font-medium text-navy">Sign in</h1>
        <p className="mt-1 text-base text-muted">Choose your role to continue.</p>

        <form action={signIn} className="mt-5 flex flex-col gap-3">
          {ROLES.map((role) => (
            <button
              key={role.id}
              type="submit"
              name="role"
              value={role.id}
              className="flex min-h-24 w-full items-center gap-4 rounded-2xl border border-line bg-card p-5 text-left transition-colors active:bg-page"
            >
              <RoleIcon role={role.id} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-lg font-medium text-navy">{role.name}</span>
                <span className="text-sm text-ink">{role.department}</span>
                <span className="mt-1 text-sm text-muted">{role.summary}</span>
              </span>
              <Chevron />
            </button>
          ))}
        </form>

        <div className="mt-auto pt-8">
          <ResetDemo />
          <p className="text-center text-sm text-muted">Built for the KGOC AI Hackathon. Demo data, not real plant data.</p>
        </div>
      </main>
    </>
  );
}
