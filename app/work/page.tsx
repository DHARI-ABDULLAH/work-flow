import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AppHeader } from "@/components/AppHeader";
import { getRole } from "@/lib/session";
import { errorDetail, explainQueryError, getSupabase } from "@/lib/supabase";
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

function Problem({ title, detail }: { title: string; detail?: string | null }) {
  return (
    <Card title="Demo data">
      <p role="alert" className="font-medium">
        {title}
      </p>
      {detail ? <p className="mt-1 break-words text-sm text-muted">{detail}</p> : null}
    </Card>
  );
}

type Counts =
  | { ok: true; requests: number; equipment: number; parts: number }
  | { ok: false; title: string; detail: string | null };

/** Reads the three table counts. Never throws: a failure comes back as a message. */
async function readCounts(): Promise<Counts> {
  const supabase = getSupabase();
  if (!supabase.ok) {
    return { ok: false, title: "Database not connected.", detail: supabase.problem };
  }
  try {
    // A normal read (not a HEAD request), so a failure carries its reason.
    const count = (table: string, column: string) =>
      supabase.client.from(table).select(column, { count: "exact" }).limit(1);
    const results = await Promise.all([
      count("requests", "request_no"),
      count("equipment", "tag_no"),
      count("spare_parts", "part_no"),
    ]);
    const failed = results.find((result) => result.error);
    if (failed?.error) {
      console.error("Work Flow: database read failed:", errorDetail(failed.error));
      return {
        ok: false,
        title: explainQueryError(failed.error),
        detail: errorDetail(failed.error),
      };
    }
    const [requests, equipment, parts] = results.map((result) => result.count ?? 0);
    return { ok: true, requests, equipment, parts };
  } catch (error) {
    const name = error instanceof Error ? error.name : "Error";
    console.error("Work Flow: database read threw:", name);
    return { ok: false, title: explainQueryError(error), detail: name };
  }
}

/** Confirms the deployed app can read the seeded demo data. */
async function DemoDataCard() {
  await connection();
  const counts = await readCounts();

  if (!counts.ok) return <Problem title={counts.title} detail={counts.detail} />;
  if (!counts.requests) {
    return (
      <Problem title="The tables are empty. Run supabase/seed.sql in the Supabase SQL Editor." />
    );
  }

  const rows = [
    ["Requests", counts.requests],
    ["Equipment tags", counts.equipment],
    ["Spare parts", counts.parts],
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
