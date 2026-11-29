import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Notice, Skeleton } from "@/components/Card";
import { NewRequestForm } from "@/components/NewRequestForm";
import { listEquipment } from "@/lib/requests";
import { getRole } from "@/lib/session";

export default function NewRequestPage() {
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4 md:gap-6">
      <h1 className="text-2xl font-semibold tracking-tight text-navy md:text-3xl">New request</h1>
      <Suspense fallback={<FormSkeleton />}>
        <NewRequest />
      </Suspense>
    </div>
  );
}

async function NewRequest() {
  const role = await getRole();
  if (!role) redirect("/");
  if (role.id !== "operator") {
    return (
      <Notice
        title="Only the Operator can raise a request."
        detail={`You are signed in as ${role.name}.`}
      />
    );
  }

  const equipment = await listEquipment();
  if (!equipment.ok) return <Notice title={equipment.title} detail={equipment.detail} />;
  return <NewRequestForm equipment={equipment.data} />;
}

function FormSkeleton() {
  return (
    <div role="status" aria-label="Loading form" className="flex flex-col gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="rounded-2xl border border-line bg-card p-4">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="mt-3 h-12 w-full rounded-xl" />
        </div>
      ))}
      <Skeleton className="h-12 w-full rounded-xl" />
    </div>
  );
}
