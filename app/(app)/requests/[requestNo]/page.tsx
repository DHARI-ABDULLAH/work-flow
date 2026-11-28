import { Suspense } from "react";
import { redirect } from "next/navigation";
import { BackLink } from "@/components/BackLink";
import { Notice, Skeleton } from "@/components/Card";
import { RequestView } from "@/components/RequestView";
import { getRequest, listEvents, listParts } from "@/lib/requests";
import { getRole } from "@/lib/session";

export default function RequestPage({ params, searchParams }: PageProps<"/requests/[requestNo]">) {
  return (
    <>
      <BackLink href="/work">My work</BackLink>
      <Suspense fallback={<RequestSkeleton />}>
        <LoadRequest params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function LoadRequest({
  params,
  searchParams,
}: Pick<PageProps<"/requests/[requestNo]">, "params" | "searchParams">) {
  const role = await getRole();
  if (!role) redirect("/");

  const { requestNo: raw } = await params;
  const justRaised = (await searchParams).raised === "1";
  const requestNo = decodeURIComponent(raw).trim().toUpperCase();
  if (!/^R-\d+$/.test(requestNo)) {
    return <Notice title="This is not a request number." detail="Request numbers look like R-405." />;
  }

  const [request, events, parts] = await Promise.all([
    getRequest(requestNo),
    listEvents(requestNo),
    listParts(),
  ]);
  if (!request.ok) return <Notice title={request.title} detail={request.detail} />;
  if (!request.data) return <Notice title={`Request ${requestNo} was not found.`} />;

  return (
    <RequestView
      key={requestNo}
      roleId={role.id}
      justRaised={justRaised}
      initial={{
        request: request.data,
        // null = not loaded: the page shows placeholders and reads it again, never "no history".
        events: events.ok ? events.data : null,
        parts: parts.ok ? parts.data : null,
      }}
    />
  );
}

function RequestSkeleton() {
  return (
    <div role="status" aria-label="Loading request" className="flex flex-col gap-4">
      <div className="rounded-2xl border border-line bg-card p-4">
        <Skeleton className="h-3 w-12" />
        <Skeleton className="mt-3 h-6 w-4/5" />
        <Skeleton className="mt-3 h-4 w-1/2" />
        <div className="mt-4 flex gap-2">
          <Skeleton className="h-5 w-28 rounded-full" />
          <Skeleton className="h-5 w-14 rounded-full" />
        </div>
      </div>
      {[0, 1, 2].map((i) => (
        <div key={i} className="rounded-2xl border border-line bg-card p-4">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="mt-3 h-5 w-2/5" />
          <Skeleton className="mt-3 h-4 w-3/4" />
        </div>
      ))}
    </div>
  );
}
