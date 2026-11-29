import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Notice, Skeleton } from "@/components/Card";
import { EquipmentList } from "@/components/EquipmentList";
import { listEquipment, listRequests } from "@/lib/requests";
import { getRole } from "@/lib/session";

export default function EquipmentPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight text-navy md:text-3xl">Equipment</h1>
      <Suspense fallback={<EquipmentSkeleton />}>
        <Equipment />
      </Suspense>
    </>
  );
}

async function Equipment() {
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

  const [equipment, requests] = await Promise.all([listEquipment(), listRequests(role.id)]);
  if (!equipment.ok) return <Notice title={equipment.title} detail={equipment.detail} />;

  return (
    <>
      <p className="-mt-2 text-base text-muted">
        Priority follows the units left. Open a unit to see its history.
      </p>
      <EquipmentList
        roleId={role.id}
        initialEquipment={equipment.data}
        initialRequests={requests.ok ? requests.data : null}
      />
    </>
  );
}

function EquipmentSkeleton() {
  return (
    <div role="status" aria-label="Loading equipment" className="flex flex-col gap-4 md:gap-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-4">
        <Skeleton className="h-12 rounded-xl md:flex-1" />
        <Skeleton className="h-14 rounded-xl md:w-[34rem]" />
      </div>
      <div className="grid gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="rounded-2xl border border-line bg-card p-4">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="mt-2 h-3 w-32" />
            <Skeleton className="mt-4 h-4 w-full" />
            <Skeleton className="mt-3 h-4 w-full" />
            <Skeleton className="mt-3 h-4 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
