import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Notice, Skeleton } from "@/components/Card";
import { WorkList } from "@/components/WorkList";
import { listRequests } from "@/lib/requests";
import { getRole } from "@/lib/session";

export default function MyWorkPage() {
  return (
    <>
      <h1 className="text-2xl font-medium text-navy">My work</h1>
      <Suspense fallback={<WorkSkeleton />}>
        <Work />
      </Suspense>
    </>
  );
}

async function Work() {
  const role = await getRole();
  if (!role) redirect("/");

  const requests = await listRequests(role.id);
  if (!requests.ok) return <Notice title={requests.title} detail={requests.detail} />;
  return <WorkList roleId={role.id} requests={requests.data} />;
}

function WorkSkeleton() {
  return (
    <div role="status" aria-label="Loading requests" className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-2xl border border-line bg-card p-3">
            <Skeleton className="h-8 w-10" />
            <Skeleton className="mt-3 h-3 w-full" />
          </div>
        ))}
      </div>
      <Skeleton className="h-12 rounded-xl" />
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-11 rounded-xl" />
        <Skeleton className="h-11 rounded-xl" />
      </div>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="rounded-2xl border border-line bg-card p-4">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-14" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <Skeleton className="mt-3 h-4 w-4/5" />
          <Skeleton className="mt-4 h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}
