import { Suspense } from "react";
import { redirect } from "next/navigation";
import { BackLink } from "@/components/BackLink";
import { Notice, Skeleton } from "@/components/Card";
import { UnitView } from "@/components/UnitView";
import { modelId } from "@/lib/advisor/claude";
import { getSavedAdvice, listEquipment, listUnitRequests } from "@/lib/requests";
import { getRole } from "@/lib/session";

export default function UnitPage({ params }: PageProps<"/equipment/[unit]">) {
  return (
    <>
      <BackLink href="/equipment">Equipment</BackLink>
      <Suspense fallback={<UnitSkeleton />}>
        <LoadUnit params={params} />
      </Suspense>
    </>
  );
}

async function LoadUnit({ params }: Pick<PageProps<"/equipment/[unit]">, "params">) {
  const role = await getRole();
  if (!role) redirect("/");
  if (role.id === "store_keeper") {
    return (
      <Notice
        title="The Equipment page is for the Operator and the Engineer."
        detail={`You are signed in as ${role.name}.`}
      />
    );
  }

  const { unit: raw } = await params;
  const tag = decodeURIComponent(raw).trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9-]{0,20}$/.test(tag)) {
    return <Notice title="This is not a unit tag." detail="Unit tags look like P-204." />;
  }

  // One round trip, not three: the history and the saved advice do not depend on the equipment.
  const [equipment, history, advice] = await Promise.all([
    listEquipment(),
    listUnitRequests(tag),
    getSavedAdvice(role.id, tag),
  ]);
  if (!equipment.ok) return <Notice title={equipment.title} detail={equipment.detail} />;

  const row = equipment.data.find((candidate) => candidate.tag_no === tag);
  if (!row) return <Notice title={`Tag ${tag} was not found.`} />;
  // An accessory has no history page of its own: it belongs to its unit.
  if (row.tag_no !== row.unit) redirect(`/equipment/${row.unit}`);

  return (
    <UnitView
      key={tag}
      roleId={role.id}
      unitTag={tag}
      // null = not loaded: the page shows placeholders and reads it again, never an empty list.
      initial={{ equipment: equipment.data, history: history.ok ? history.data : null }}
      initialAdvice={advice.ok ? advice.data : undefined}
      model={modelId()}
    />
  );
}

function UnitSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading unit"
      className="grid gap-4 md:gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start"
    >
      <div className="flex flex-col gap-4 md:gap-6">
        <div className="rounded-2xl border border-line bg-card p-4 md:p-5">
          <Skeleton className="h-4 w-12" />
          <Skeleton className="mt-3 h-6 w-3/5" />
          <Skeleton className="mt-4 h-5 w-32 rounded-full" />
          <Skeleton className="mt-3 h-4 w-4/5" />
        </div>
        {[0, 1].map((i) => (
          <div key={i} className="rounded-2xl border border-line bg-card p-4 md:p-5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-3 h-5 w-4/5" />
            <Skeleton className="mt-3 h-4 w-2/3" />
          </div>
        ))}
      </div>
      <div className="rounded-2xl border border-line bg-card p-4 md:p-5">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="mt-4 h-20 w-full" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="mt-4 rounded-xl border border-line p-3">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="mt-2 h-4 w-4/5" />
          </div>
        ))}
      </div>
    </div>
  );
}
