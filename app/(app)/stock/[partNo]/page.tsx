import { Suspense } from "react";
import { redirect } from "next/navigation";
import { BackLink } from "@/components/BackLink";
import { Notice, Skeleton } from "@/components/Card";
import { PartView } from "@/components/PartView";
import { getPart, listPartRequests } from "@/lib/requests";
import { getRole } from "@/lib/session";

export default function PartPage({ params }: PageProps<"/stock/[partNo]">) {
  return (
    <>
      <BackLink href="/stock">Stock</BackLink>
      <Suspense fallback={<PartSkeleton />}>
        <LoadPart params={params} />
      </Suspense>
    </>
  );
}

async function LoadPart({ params }: Pick<PageProps<"/stock/[partNo]">, "params">) {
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

  const { partNo: raw } = await params;
  const partNo = decodeURIComponent(raw).trim().toUpperCase();
  if (!/^S-\d+$/.test(partNo)) {
    return <Notice title="This is not a spare part number." detail="Spare part numbers look like S-17." />;
  }

  const [part, requests] = await Promise.all([getPart(partNo), listPartRequests()]);
  if (!part.ok) return <Notice title={part.title} detail={part.detail} />;
  if (!part.data) return <Notice title={`Spare part ${partNo} was not found.`} />;

  return (
    <PartView
      key={partNo}
      initial={{ part: part.data, requests: requests.ok ? requests.data : null }}
    />
  );
}

function PartSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading spare part"
      className="grid gap-4 md:gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start"
    >
      <div className="rounded-2xl border border-line bg-card p-4 md:p-5">
        <Skeleton className="h-6 w-3/5" />
        <Skeleton className="mt-2 h-4 w-12" />
        <div className="mt-5 grid grid-cols-3 gap-x-2 gap-y-4">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i}>
              <Skeleton className="h-3 w-12" />
              <Skeleton className="mt-2 h-5 w-6" />
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-4 md:gap-6">
        {[0, 1].map((i) => (
          <div key={i} className="rounded-2xl border border-line bg-card p-4 md:p-5">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="mt-3 h-5 w-4/5" />
            <Skeleton className="mt-3 h-4 w-2/3" />
          </div>
        ))}
      </div>
    </div>
  );
}
