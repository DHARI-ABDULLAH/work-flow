import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AppHeader } from "@/components/AppHeader";
import { getRole } from "@/lib/session";
import { getSupabase } from "@/lib/supabase";
import { signOut } from "../actions";

export default function MyWorkPage() {
  return (
    <>
      <AppHeader>
        <Suspense fallback={null}>
          <SignedInAs />
        </Suspense>
      </AppHeader>
      <main className="flex flex-1 flex-col gap-4 px-4 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <h1 className="text-2xl font-semibold text-navy">My work</h1>
        <Suspense fallback={<Card title="Signed in as">Loading...</Card>}>
          <RoleCard />
        </Suspense>
        <Suspense fallback={<Card title="Demo data">Checking the database...</Card>}>
          <DemoDataCard />
        </Suspense>
      </main>
    </>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
      <h2 className="text-sm font-medium text-muted">{title}</h2>
      <div className="mt-1 text-base text-ink">{children}</div>
    </section>
  );
}

/** Header: the role by name, and a way back to the sign-in screen. */
async function SignedInAs() {
  const role = await getRole();
  if (!role) return null;
  return (
    <form action={signOut} className="flex items-center gap-3">
      <span className="text-sm font-medium">{role.name}</span>
      <button
        type="submit"
        className="min-h-11 rounded-lg border border-white/40 px-3 text-sm font-medium active:bg-white/10"
      >
        Switch role
      </button>
    </form>
  );
}

async function RoleCard() {
  const role = await getRole();
  if (!role) redirect("/");
  return (
    <Card title="Signed in as">
      <p className="text-lg font-semibold text-navy">{role.name}</p>
      <p className="text-muted">{role.department}</p>
    </Card>
  );
}

/** Confirms the deployed app can read the seeded demo data. */
async function DemoDataCard() {
  await connection();
  const supabase = getSupabase();
  if (!supabase) {
    return (
      <Card title="Demo data">
        Database not connected. Set NEXT_PUBLIC_SUPABASE_URL and
        NEXT_PUBLIC_SUPABASE_ANON_KEY, then redeploy.
      </Card>
    );
  }

  const count = (table: string) =>
    supabase.from(table).select("*", { count: "exact", head: true });
  const [requests, equipment, parts] = await Promise.all([
    count("requests"),
    count("equipment"),
    count("spare_parts"),
  ]);

  if (requests.error || equipment.error || parts.error) {
    return (
      <Card title="Demo data">
        Database connected, but the tables could not be read. Run
        supabase/schema.sql, then supabase/seed.sql, in the Supabase SQL Editor.
      </Card>
    );
  }
  if (!requests.count) {
    return (
      <Card title="Demo data">
        The tables are empty. Run supabase/seed.sql in the Supabase SQL Editor.
      </Card>
    );
  }

  const rows = [
    ["Requests", requests.count],
    ["Equipment tags", equipment.count ?? 0],
    ["Spare parts", parts.count ?? 0],
  ] as const;
  return (
    <Card title="Demo data">
      <dl className="mt-1 divide-y divide-line">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between py-2">
            <dt>{label}</dt>
            <dd className="text-lg font-semibold tabular-nums text-navy">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
