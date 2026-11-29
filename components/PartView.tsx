"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Card, SectionSkeleton } from "@/components/Card";
import { Chevron } from "@/components/Chevron";
import { BelowMinimumChip, PriorityChip } from "@/components/Chips";
import { Figure } from "@/components/StockList";
import { formatDate, sentenceCase } from "@/lib/format";
import { useLive } from "@/lib/live";
import { getPart, listPartRequests } from "@/lib/requests";
import { WAITING_LABEL, isBelowMinimum, requestsForPart, usedOn, type PartRequest } from "@/lib/stock";
import type { PartRow } from "@/lib/types";
import { sortForWork } from "@/lib/work";

/** requests is null until the requests that use parts have been read. */
type Data = { part: PartRow; requests: PartRequest[] | null };

const LIVE_TABLES = ["spare_parts", "requests"] as const;

/** One spare part: its stock, the requests it is reserved against, and the requests waiting for it. */
export function PartView({ initial }: { initial: Data }) {
  // Starts with what the server loaded, then follows changes made on other phones.
  const [data, setData] = useState(initial);
  // A read of the requests that failed while there is still nothing to show.
  const [requestsFailed, setRequestsFailed] = useState(false);
  const partNo = initial.part.part_no;

  useLive(`part-${partNo}`, LIVE_TABLES, async () => {
    const [part, requests] = await Promise.all([getPart(partNo), listPartRequests()]);
    setRequestsFailed(!requests.ok);
    setData((current) => ({
      part: part.ok && part.data ? part.data : current.part,
      requests: requests.ok ? requests.data : current.requests,
    }));
  });

  const { part } = data;
  const lists = useMemo(() => {
    if (data.requests === null) return null;
    const found = requestsForPart(partNo, data.requests);
    return { reserved: sortForWork(found.reserved), waiting: sortForWork(found.waiting) };
  }, [partNo, data.requests]);
  const below = isBelowMinimum(part);

  return (
    // From 1024px two columns: the stock on the left, the requests that hold or wait for the part on the right.
    <div className="grid gap-4 md:gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-xl leading-snug font-medium text-navy md:text-2xl">
              {sentenceCase(part.part_name)}
            </h1>
            <p className="mt-1 text-base text-muted">{part.part_no}</p>
          </div>
          {below ? <BelowMinimumChip /> : null}
        </div>

        <dl className="mt-5 grid grid-cols-3 gap-x-2 gap-y-4">
          <Figure label="In store" value={part.in_store} />
          <Figure label="Reserved" value={part.reserved} />
          <Figure label="Available" value={part.available} strong />
          <Figure label="On order" value={part.on_order} />
          <Figure label="Minimum" value={part.minimum_stock} />
        </dl>

        <p className="mt-5 text-sm text-muted">
          {below
            ? `Below minimum: ${part.in_store} in store, minimum ${part.minimum_stock}.`
            : "At or above the minimum stock."}
          {part.used_on ? ` Used on ${usedOn(part.used_on).toLowerCase()}.` : ""}
        </p>
      </Card>

      <div className="flex min-w-0 flex-col gap-4 md:gap-6">
        {lists === null ? (
          <>
            <SectionSkeleton label="Reserved against" failed={requestsFailed} />
            <SectionSkeleton label="Waiting for this part" failed={requestsFailed} />
          </>
        ) : (
          <>
            <RequestGroup
              label="Reserved against"
              count={lists.reserved.length}
              hint="Stock is held for these requests until the Store Keeper sends it."
              empty="No request holds this part."
              requests={lists.reserved}
              detail={() => "Ready to send"}
            />

            <RequestGroup
              label="Waiting for this part"
              count={lists.waiting.length}
              hint="The Store has not got the part for these requests yet."
              empty="No request is waiting for this part."
              requests={lists.waiting}
              detail={(request) =>
                `${request.part_status ? (WAITING_LABEL[request.part_status] ?? "") : ""}${
                  request.expected_date ? ` · expected ${formatDate(request.expected_date)}` : ""
                }`
              }
            />
          </>
        )}
      </div>
    </div>
  );
}

function RequestGroup({
  label,
  count,
  hint,
  empty,
  requests,
  detail,
}: {
  label: string;
  count: number;
  hint: string;
  empty: string;
  requests: PartRequest[];
  detail: (request: PartRequest) => string;
}) {
  return (
    <Card label={`${label} (${count})`}>
      {requests.length === 0 ? (
        <p className="mt-1 text-base text-muted">{empty}</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">{hint}</p>
          <ul className="mt-2 divide-y divide-line">
            {requests.map((request) => (
              <li key={request.request_no}>
                <Link
                  href={`/requests/${request.request_no}`}
                  className="flex min-h-14 items-center gap-3 py-3 transition-colors hover:bg-page active:bg-page"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex items-center justify-between gap-3">
                      <span className="text-base font-medium text-navy">{request.request_no}</span>
                      <PriorityChip priority={request.priority} />
                    </span>
                    <span className="text-base text-ink">{sentenceCase(request.work_description)}</span>
                    <span className="text-sm text-muted">
                      {request.tag_no} · {detail(request)}
                    </span>
                  </span>
                  <Chevron />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
