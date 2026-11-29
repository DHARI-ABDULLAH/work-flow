import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Notice, Skeleton } from "@/components/Card";
import { WorkList } from "@/components/WorkList";
import { listRequests } from "@/lib/requests";
import { getRole } from "@/lib/session";

export default function MyWorkPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight text-navy md:text-3xl">My work</h1>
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
    <div role="status" aria-label="Loading requests" className="flex flex-col gap-4 md:gap-6">
      <div className="grid grid-cols-3 gap-3 md:grid-cols-4 md:gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`rounded-2xl border border-line bg-card p-3 md:p-4 ${i === 3 ? "hidden md:block" : ""}`}>
            <Skeleton className="h-8 w-10 md:h-10" />
            <Skeleton className="mt-3 h-3 w-full" />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-3 md:flex-row md:gap-4">
        <Skeleton className="h-12 rounded-xl md:flex-1" />
        <div className="grid grid-cols-2 gap-3 md:flex md:gap-4">
          <Skeleton className="h-11 rounded-xl md:w-48" />
          <Skeleton className="h-11 rounded-xl md:w-48" />
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2 md:gap-4 lg:hidden">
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
      <div className="hidden overflow-hidden rounded-2xl border border-line bg-card lg:block">
        <Skeleton className="h-10 rounded-none" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center gap-6 border-t border-line px-4 py-4">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-5 w-24 rounded-full" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
