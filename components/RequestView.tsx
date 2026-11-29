"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { performAction } from "@/app/(app)/requests/actions";
import { Card, Notice, SectionSkeleton, Skeleton } from "@/components/Card";
import { RequestRoute } from "@/components/RequestRoute";
import { PriorityChip, StatusChip } from "@/components/Chips";
import { actionFor, type ActionSpec } from "@/lib/actions";
import { formatDate, formatDateTime, sentenceCase, splitPart, todayInKuwait } from "@/lib/format";
import { useLive } from "@/lib/live";
import { getRequest, listEvents, listParts } from "@/lib/requests";
import type { RoleId } from "@/lib/roles";
import type { EventRow, PartRow, PartStatus, RequestRow } from "@/lib/types";
import { buildRoute } from "@/lib/route";
import { DEPARTMENT_LABEL, isOpen, priorityReason } from "@/lib/work";

/** events and parts are null until they have been read. */
type Data = { request: RequestRow; events: EventRow[] | null; parts: PartRow[] | null };

const LIVE_TABLES = ["requests", "events", "spare_parts", "equipment"] as const;

/** One request: the same information for every role, plus this role's one action. */
export function RequestView({
  roleId,
  initial,
  justRaised = false,
}: {
  roleId: RoleId;
  initial: Data;
  /** True when the Operator has just saved this request. */
  justRaised?: boolean;
}) {
  // Starts with what the server loaded, then follows changes made on other phones.
  const [data, setData] = useState(initial);
  // A read of the history that failed while there is still nothing to show.
  const [eventsFailed, setEventsFailed] = useState(false);
  const requestNo = initial.request.request_no;

  async function refresh() {
    const [request, events, parts] = await Promise.all([
      getRequest(requestNo),
      listEvents(requestNo),
      listParts(),
    ]);
    setEventsFailed(!events.ok);
    setData((current) => ({
      request: request.ok && request.data ? request.data : current.request,
      events: events.ok ? events.data : current.events,
      parts: parts.ok ? parts.data : current.parts,
    }));
  }
  useLive(`request-${requestNo}`, LIVE_TABLES, refresh);

  const r = data.request;
  const partNo = splitPart(r.spare_part)?.partNo ?? null;
  const part = data.parts?.find((p) => p.part_no === partNo) ?? null;

  // A request with no spare part is not Store work.
  if (roleId === "store_keeper" && !r.spare_part) {
    return (
      <Notice
        title={`Request ${r.request_no} has no spare part.`}
        detail="Only requests with a spare part are shown to the Store."
      />
    );
  }

  return (
    // From 1024px two columns: the story of the request on the left, the part and the facts on the right.
    <div className="grid gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_26rem]">
      <div className="flex min-w-0 flex-col gap-4 md:gap-6">
        {justRaised ? (
          <Card label="Request raised">
            <p className="mt-1 text-4xl leading-tight font-medium text-navy tabular-nums">{r.request_no}</p>
            <p className="mt-1 text-base text-muted">Use this number to follow the request.</p>
          </Card>
        ) : null}
        <Summary request={r} />
        <NextStep request={r}>
          {data.parts === null && r.spare_part ? (
            // The action depends on the stock: wait for it instead of offering the wrong button.
            <div role="status" aria-label="Loading the next action" className="mt-4">
              <Skeleton className="h-12 w-full rounded-xl" />
            </div>
          ) : (
            <ActionPanel
              key={r.step}
              spec={actionFor(roleId, r, part)}
              request={r}
              parts={data.parts ?? []}
              onDone={refresh}
            />
          )}
        </NextStep>
        {data.events === null ? (
          <>
            <SectionSkeleton label="Request route" rows={3} failed={eventsFailed} />
            <SectionSkeleton label="History" rows={3} failed={eventsFailed} />
          </>
        ) : (
          <>
            <RequestRoute route={buildRoute(r, data.events)} />
            <History events={data.events} />
          </>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-4 md:gap-6">
        {r.spare_part ? (
          <SparePart
            request={r}
            stock={roleId === "store_keeper" ? part : null}
            stockHref={roleId !== "operator" && partNo ? `/stock/${partNo}` : undefined}
          />
        ) : null}
        <Details request={r} historyHref={roleId !== "store_keeper" ? `/equipment/${r.unit}` : undefined} />
      </div>
    </div>
  );
}

/** Request number, what was seen, status and priority. */
function Summary({ request: r }: { request: RequestRow }) {
  return (
    <Card>
      <p className="text-base font-medium text-navy">{r.request_no}</p>
      <h1 className="mt-1 text-xl leading-snug font-medium text-ink md:text-2xl">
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

/** Who has the next step, and the action button when it is this role's step. */
function NextStep({ request: r, children }: { request: RequestRow; children: React.ReactNode }) {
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
      {children}
    </Card>
  );
}

const FIELD =
  "min-h-12 w-full rounded-xl border border-line bg-card px-3 text-base text-ink transition-colors hover:border-navy/40 focus:border-navy focus:outline-none";

/** The one action this role can take now. Nothing is shown when there is none. */
function ActionPanel({
  spec,
  request,
  parts,
  onDone,
}: {
  spec: ActionSpec | null;
  request: RequestRow;
  parts: PartRow[];
  onDone: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [partNo, setPartNo] = useState("");
  const [expectedDate, setExpectedDate] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!spec) return null;

  const missing =
    (spec.input === "date" && !expectedDate) || (spec.input === "reason" && !reason.trim());

  function run() {
    if (!spec) return;
    setError(null);
    startTransition(async () => {
      const result = await performAction({
        requestNo: request.request_no,
        action: spec.id,
        note: spec.input === "reason" ? reason : undefined,
        expectedDate: spec.input === "date" ? expectedDate : undefined,
        partNo: spec.input === "part" ? partNo : undefined,
      });
      if (!result.ok) setError(result.message);
      await onDone();
    });
  }

  // A quiet action (cancel) stays a plain link until the person asks for it.
  if (spec.quiet && !open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 -mb-2 flex min-h-11 items-center text-sm text-muted underline underline-offset-4 transition-colors hover:text-navy active:text-navy"
      >
        {spec.label}
      </button>
    );
  }

  const today = todayInKuwait();
  const matching = parts.filter((p) =>
    (p.used_on ?? "").split(";").some((name) => name.trim() === request.equipment),
  );
  const partChoices = matching.length > 0 ? matching : parts;

  return (
    <form
      className="mt-4 flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!missing && !pending) run();
      }}
    >
      {spec.input === "part" ? (
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted">Spare part needed</span>
          <select value={partNo} onChange={(e) => setPartNo(e.target.value)} className={FIELD}>
            <option value="">No spare part needed</option>
            {partChoices.map((p) => (
              <option key={p.part_no} value={p.part_no}>
                {p.part_no} · {sentenceCase(p.part_name)}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {spec.input === "date" ? (
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted">Expected date</span>
          <input
            type="date"
            required
            min={today}
            value={expectedDate}
            onChange={(e) => setExpectedDate(e.target.value)}
            className={FIELD}
          />
        </label>
      ) : null}

      {spec.input === "reason" ? (
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted">Reason for cancelling</span>
          <input
            type="text"
            required
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={FIELD}
          />
        </label>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm text-cancelled-fg">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending || missing}
        className="min-h-12 w-full rounded-xl bg-teal px-4 text-base font-medium text-white transition-opacity hover:opacity-90 active:opacity-90 disabled:opacity-50"
      >
        {pending ? "Saving..." : spec.label}
      </button>

      {spec.quiet ? (
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="-my-1 flex min-h-11 items-center justify-center text-sm text-muted transition-colors hover:text-navy active:text-navy"
        >
          Keep request
        </button>
      ) : null}
    </form>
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
function SparePart({
  request: r,
  stock,
  stockHref,
}: {
  request: RequestRow;
  stock: PartRow | null;
  /** The Stock page of this part, for the roles that can open it. */
  stockHref?: string;
}) {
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
              <span
                className={`block h-1 rounded-full transition-colors duration-300 ${reached ? "bg-navy" : "bg-line"}`}
              />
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
      {stock ? (
        <p className="mt-1 text-sm text-muted">
          In store {stock.in_store} · reserved {stock.reserved} · available {stock.available}
          {stock.on_order ? ` · on order ${stock.on_order}` : ""}
        </p>
      ) : null}
      {stockHref ? (
        <Link
          href={stockHref}
          className="mt-2 -mb-2 flex min-h-11 items-center text-sm text-muted underline underline-offset-4 transition-colors hover:text-navy active:text-navy"
        >
          View stock for {part?.partNo}
        </Link>
      ) : null}
    </Card>
  );
}

function Details({ request: r, historyHref }: { request: RequestRow; historyHref?: string }) {
  const rows: [string, string][] = [
    ["Equipment", sentenceCase(r.equipment)],
    // A main unit is its own tag: show one row, not two with the same value.
    ...(r.unit === r.tag_no
      ? ([["Unit / tag number", r.unit]] as [string, string][])
      : ([["Unit", r.unit], ["Tag number", r.tag_no]] as [string, string][])),
    ["Work type", sentenceCase(r.work_type)],
    ["Equipment stopped", sentenceCase(r.equipment_stopped)],
    ["Requested", formatDate(r.request_date)],
    ["Last update", formatDate(r.last_update)],
  ];
  if (r.done_date) rows.push(["Done", formatDate(r.done_date)]);
  if (r.part_wait_hours !== null && r.spare_part) {
    rows.push(["Part wait", `${r.part_wait_hours} ${Number(r.part_wait_hours) === 1 ? "hour" : "hours"}`]);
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
      {historyHref ? (
        <Link
          href={historyHref}
          className="mt-2 -mb-2 flex min-h-11 items-center text-sm text-muted underline underline-offset-4 transition-colors hover:text-navy active:text-navy"
        >
          View history of {r.unit}
        </Link>
      ) : null}
    </Card>
  );
}

/** "26-Nov-2026", with the Kuwait time for actions taken in the app. */
function eventTime(at: string): string {
  // Seed events are stored at 00:00 UTC of their date: they carry a date only.
  const seeded = new Date(at).getTime() % 86_400_000 === 0;
  return seeded ? formatDate(at) : formatDateTime(at);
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
                  {eventTime(event.at)}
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
