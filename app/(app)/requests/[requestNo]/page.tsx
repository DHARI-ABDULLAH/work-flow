import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, Notice, Skeleton } from "@/components/Card";
import { PriorityChip, StatusChip } from "@/components/Chips";
import { formatDate, sentenceCase, splitPart } from "@/lib/format";
import { getRequest, listEvents } from "@/lib/requests";
import { getRole } from "@/lib/session";
import type { EventRow, PartStatus, RequestRow } from "@/lib/types";
import { DEPARTMENT_LABEL, isOpen, priorityReason } from "@/lib/work";

export default function RequestPage({ params }: PageProps<"/requests/[requestNo]">) {
  return (
    <>
      <Link
        href="/work"
        className="-my-2 -ml-1 flex min-h-11 items-center gap-1 self-start text-sm text-muted transition-colors active:text-navy"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12.5 4.5 7 10l5.5 5.5" />
        </svg>
        My work
      </Link>
      <Suspense fallback={<RequestSkeleton />}>
        <RequestView params={params} />
      </Suspense>
    </>
  );
}

async function RequestView({ params }: Pick<PageProps<"/requests/[requestNo]">, "params">) {
  const role = await getRole();
  if (!role) redirect("/");

  const { requestNo: raw } = await params;
  const requestNo = decodeURIComponent(raw).trim().toUpperCase();
  if (!/^R-\d+$/.test(requestNo)) {
    return <Notice title="This is not a request number." detail="Request numbers look like R-405." />;
  }

  const [request, events] = await Promise.all([getRequest(requestNo), listEvents(requestNo)]);
  if (!request.ok) return <Notice title={request.title} detail={request.detail} />;
  if (!request.data) return <Notice title={`Request ${requestNo} was not found.`} />;

  const r = request.data;
  // A request with no spare part is not Store work.
  if (role.id === "store_keeper" && !r.spare_part) {
    return (
      <Notice
        title={`Request ${r.request_no} has no spare part.`}
        detail="Only requests with a spare part are shown to the Store."
      />
    );
  }

  return (
    <>
      <Summary request={r} />
      <NextStep request={r} />
      {r.spare_part ? <SparePart request={r} /> : null}
      <Details request={r} />
      {events.ok ? (
        <History events={events.data} />
      ) : (
        <Notice title="The history could not be loaded." detail={events.detail} />
      )}
    </>
  );
}

/** Request number, what was seen, status and priority. */
function Summary({ request: r }: { request: RequestRow }) {
  return (
    <Card>
      <p className="text-sm text-muted">{r.request_no}</p>
      <h1 className="mt-1 text-xl leading-snug font-medium text-navy">
        {sentenceCase(r.work_description)}
      </h1>
      <p className="mt-1 text-base text-muted">
        {sentenceCase(r.equipment)} · {r.tag_no}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <StatusChip status={r.status} />
        <PriorityChip priority={r.priority} />
      </div>
      <p className="mt-2 text-sm text-muted">{priorityReason(r)}</p>
    </Card>
  );
}

/** Who has the next step. */
function NextStep({ request: r }: { request: RequestRow }) {
  const who = !isOpen(r)
    ? r.status === "Done"
      ? "Completed"
      : "Cancelled"
    : r.action_by
      ? `With ${DEPARTMENT_LABEL[r.action_by]}`
      : "Not set";
  return (
    <Card label={isOpen(r) ? "Next step" : "Closed"}>
      <p className="mt-1 text-lg font-medium text-navy">{who}</p>
      <p className="mt-1 text-base text-ink">{sentenceCase(r.remarks)}</p>
    </Card>
  );
}

const PART_STAGES = ["Store", "On the way", "At site"];

/** How far the part has travelled: 0 = not at the Store yet, 3 = at site. */
function partStage(status: PartStatus | null): number {
  switch (status) {
    case "READY AT STORE":
      return 1;
    case "ON THE WAY":
      return 2;
    case "RECEIVED AT SITE":
    case "INSTALLED":
      return 3;
    default:
      return 0;
  }
}

/** The spare part and where it is: store, on the way, at site. */
function SparePart({ request: r }: { request: RequestRow }) {
  const part = splitPart(r.spare_part);
  const stage = partStage(r.part_status);
  return (
    <Card label="Spare part">
      <p className="mt-1 text-lg font-medium text-navy">{sentenceCase(part?.partName)}</p>
      <p className="text-sm text-muted">{part?.partNo}</p>

      <ol className="mt-4 grid grid-cols-3 gap-2" aria-label="Where the part is">
        {PART_STAGES.map((label, index) => {
          const reached = stage >= index + 1;
          const current = stage === index + 1;
          return (
            <li key={label} aria-current={current ? "step" : undefined}>
              <span className={`block h-1 rounded-full ${reached ? "bg-navy" : "bg-line"}`} />
              <span
                className={`mt-2 block text-xs ${
                  current ? "font-medium text-navy" : reached ? "text-ink" : "text-muted"
                }`}
              >
                {label}
              </span>
            </li>
          );
        })}
      </ol>

      <p className="mt-4 text-base text-ink">
        {r.part_status ? sentenceCase(r.part_status) : "Not requested yet"}
        {r.expected_date ? ` · expected ${formatDate(r.expected_date)}` : ""}
      </p>
    </Card>
  );
}

function Details({ request: r }: { request: RequestRow }) {
  const rows: [string, string][] = [
    ["Equipment", sentenceCase(r.equipment)],
    ["Unit", r.unit],
    ["Tag number", r.tag_no],
    ["Work type", sentenceCase(r.work_type)],
    ["Equipment stopped", sentenceCase(r.equipment_stopped)],
    ["Requested", formatDate(r.request_date)],
    ["Last update", formatDate(r.last_update)],
  ];
  if (r.done_date) rows.push(["Done", formatDate(r.done_date)]);
  if (r.part_wait_hours !== null && r.spare_part) {
    rows.push(["Part wait", `${r.part_wait_hours} ${r.part_wait_hours === 1 ? "hour" : "hours"}`]);
  }
  return (
    <Card label="Details">
      <dl className="mt-1 divide-y divide-line">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="text-right text-base text-ink">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function History({ events }: { events: EventRow[] }) {
  return (
    <Card label="History">
      {events.length === 0 ? (
        <p className="mt-1 text-base text-muted">No history yet.</p>
      ) : (
        <ol className="mt-2 flex flex-col gap-4">
          {events.map((event) => (
            <li key={event.id} className="flex gap-3">
              <span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full bg-navy" />
              <div>
                <p className="text-base text-ink">
                  {sentenceCase(event.action)} by {event.role}
                </p>
                <p className="text-sm text-muted">
                  {formatDate(event.at)}
                  {event.note ? ` · ${sentenceCase(event.note)}` : ""}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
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
