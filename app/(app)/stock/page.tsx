import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Notice, Skeleton } from "@/components/Card";
import { StockList } from "@/components/StockList";
import { listPartRequests, listParts } from "@/lib/requests";
import { getRole } from "@/lib/session";

export default function StockPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight text-navy md:text-3xl">Stock</h1>
      <Suspense fallback={<StockSkeleton />}>
        <Stock />
      </Suspense>
    </>
  );
}

async function Stock() {
  const role = await getRole();
  if (!role) redirect("/");
  if (role.id === "operator") {
    return (
      <Notice
        title="The Stock page is for the Store Keeper and the Engineer."
        detail={`You are signed in as ${role.name}.`}
      />
    );
  }

  const [parts, requests] = await Promise.all([listParts(), listPartRequests()]);
  if (!parts.ok) return <Notice title={parts.title} detail={parts.detail} />;

  return (
    <>
      <p className="-mt-2 text-base text-muted">
        {role.id === "engineer"
          ? "View only. The Store Keeper reserves and sends parts from each request."
          : "Stock is reserved from a request, never directly."}
      </p>
      <StockList
        roleId={role.id}
        initialParts={parts.data}
        initialRequests={requests.ok ? requests.data : null}
      />
    </>
  );
}

function StockSkeleton() {
  return (
    <div role="status" aria-label="Loading stock" className="flex flex-col gap-4 md:gap-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-4">
        <Skeleton className="h-12 rounded-xl md:flex-1" />
        <Skeleton className="h-14 rounded-xl md:w-[30rem]" />
      </div>
      <div className="grid gap-3 md:grid-cols-2 md:gap-4 lg:hidden">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-2xl border border-line bg-card p-4">
            <Skeleton className="h-5 w-3/5" />
            <Skeleton className="mt-2 h-3 w-12" />
            <div className="mt-5 grid grid-cols-4 gap-2">
              {[0, 1, 2, 3].map((j) => (
                <div key={j}>
                  <Skeleton className="h-3 w-10" />
                  <Skeleton className="mt-2 h-5 w-6" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="hidden overflow-hidden rounded-2xl border border-line bg-card lg:block">
        <Skeleton className="h-10 rounded-none" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center gap-6 border-t border-line px-4 py-4">
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-4 w-12" />
            <Skeleton className="h-4 w-12" />
            <Skeleton className="h-4 w-12" />
          </div>
        ))}
      </div>
    </div>
  );
}
