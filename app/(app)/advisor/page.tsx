import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AdvicePanel, AdviceSkeleton } from "@/components/AdvicePanel";
import { Skeleton } from "@/components/Card";
import { getSavedAdvice } from "@/lib/requests";
import type { RoleId } from "@/lib/roles";
import { getRole } from "@/lib/session";

const FOCUS: Record<RoleId, string> = {
  operator:
    "Equipment with no standby, equipment that keeps failing, when stopped equipment is expected back, and change-over cautions.",
  engineer:
    "The maintenance plan and service interval, parts that fail early, and the likely cause to check.",
  store_keeper:
    "What to order now and how many, parts below minimum, the longest waits caused by shortages, and when to review part quality.",
};

export default function AdvisorPage() {
  return (
    <>
      <h1 className="text-2xl font-medium text-navy">AI advisor</h1>
      <Suspense fallback={<AdvisorSkeleton />}>
        <Advisor />
      </Suspense>
    </>
  );
}

async function Advisor() {
  const role = await getRole();
  if (!role) redirect("/");

  // The saved answer is shown first; the button asks for a new one.
  const saved = await getSavedAdvice(role.id, null);
  return (
    <AdvicePanel
      unit={null}
      initial={saved.ok ? saved.data : null}
      title={`Advice for the ${role.name}`}
      intro={FOCUS[role.id]}
    />
  );
}

function AdvisorSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl border border-line bg-card p-4">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="mt-3 h-4 w-full" />
        <Skeleton className="mt-2 h-4 w-3/4" />
        <Skeleton className="mt-4 h-12 w-full rounded-xl" />
      </div>
      <AdviceSkeleton />
    </div>
  );
}
