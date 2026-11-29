import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AdvicePanel, AdviceSkeleton } from "@/components/AdvicePanel";
import { Skeleton } from "@/components/Card";
import { modelId } from "@/lib/advisor/claude";
import { loadAdvisorInput } from "@/lib/advisor/data";
import { roleInputs } from "@/lib/advisor/inputs";
import { todayInKuwait } from "@/lib/format";
import { getSavedAdvice } from "@/lib/requests";
import type { RoleId } from "@/lib/roles";
import { getRole } from "@/lib/session";
import { getSupabase } from "@/lib/supabase";

const FOCUS: Record<RoleId, { intro: string; topics: string[] }> = {
  operator: {
    intro: "Worked out from the request history of every unit.",
    topics: [
      "Equipment with no standby",
      "Equipment that keeps failing",
      "When stopped equipment is expected back",
      "Change-over cautions",
    ],
  },
  engineer: {
    intro: "Worked out from the request history and service dates of every unit.",
    topics: ["The maintenance plan and service interval", "Parts that fail early", "The likely cause to check"],
  },
  store_keeper: {
    intro: "Worked out from stock levels and the request history.",
    topics: [
      "What to order now, and how many",
      "Parts below minimum stock",
      "The longest waits caused by shortages",
      "When to review part quality",
    ],
  },
};

export default function AdvisorPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight text-navy md:text-3xl">AI advisor</h1>
      <Suspense fallback={<AdvisorSkeleton />}>
        <Advisor />
      </Suspense>
    </>
  );
}

async function Advisor() {
  const role = await getRole();
  if (!role) redirect("/");

  // The saved answer is shown first; the button asks for a new one. The numbers that
  // the AI will be given are counted now, so the page can show them.
  const supabase = await getSupabase();
  const [saved, loaded] = await Promise.all([
    getSavedAdvice(role.id, null),
    supabase.ok ? loadAdvisorInput(supabase.client, todayInKuwait()) : Promise.resolve(null),
  ]);
  return (
    <AdvicePanel
      roleId={role.id}
      unit={null}
      // undefined = the saved answer could not be read; the panel reads it again and never claims "nothing saved".
      initial={saved.ok ? saved.data : undefined}
      title={`Advice for the ${role.name}`}
      intro={FOCUS[role.id].intro}
      topics={FOCUS[role.id].topics}
      inputs={loaded?.ok ? roleInputs(loaded.input, role.id) : null}
      model={modelId()}
    />
  );
}

function AdvisorSkeleton() {
  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <div className="rounded-2xl border border-line bg-card p-4 md:p-5">
        <Skeleton className="h-14 w-14 rounded-2xl" />
        <Skeleton className="mt-4 h-5 w-48" />
        <Skeleton className="mt-3 h-4 w-full max-w-md" />
        <Skeleton className="mt-2 h-4 w-3/4 max-w-sm" />
        <Skeleton className="mt-5 h-12 w-full rounded-xl lg:max-w-sm" />
      </div>
      <AdviceSkeleton />
    </div>
  );
}
