import Link from "next/link";
import { useMemo } from "react";
import { Card } from "@/components/Card";
import { PriorityChip, StatusChip } from "@/components/Chips";
import { jobMarks, type HistoryItem, type JobMark } from "@/lib/equipment";
import { formatDate, sentenceCase, todayInKuwait } from "@/lib/format";
import { isService, monthColumns, monthTitle } from "@/lib/timeline";

type Kind = "request" | "service" | "repeat" | "duplicate";

const kindOf = (request: HistoryItem, mark: JobMark | undefined): Kind =>
  isService(request)
    ? "service"
    : mark?.kind === "repeat"
      ? "repeat"
      : mark?.kind === "duplicate"
        ? "duplicate"
        : "request";

/** The marker of a request: a dot, a diamond for a service, a ring for a repeat fault, a faint ring for a duplicate. */
function Dot({ kind, size = "size-2.5" }: { kind: Kind; size?: string }) {
  const look: Record<Kind, string> = {
    request: "rounded-full bg-navy",
    service: "rotate-45 rounded-[2px] bg-navy",
    repeat: "rounded-full border-2 border-navy bg-card",
    duplicate: "rounded-full border-2 border-muted/50 bg-card",
  };
  return <span aria-hidden="true" className={`inline-block shrink-0 ${size} ${look[kind]}`} />;
}

const LEGEND: { kind: Kind; label: string }[] = [
  { kind: "request", label: "Request" },
  { kind: "service", label: "Service" },
  { kind: "repeat", label: "Repeat fault" },
  { kind: "duplicate", label: "Duplicate" },
];

const MARK_CHIP =
  "inline-flex items-center rounded-full border border-line bg-page px-2.5 py-0.5 text-xs whitespace-nowrap text-muted";

/**
 * Every request on a unit and its accessories in the last 12 months: a strip with one
 * column per month, so the busy months show at a glance, and under it a timeline by
 * month, newest first. Each item opens its request.
 */
export function UnitTimeline({ unitTag, history }: { unitTag: string; history: HistoryItem[] }) {
  const today = todayInKuwait();
  const marks = useMemo(() => jobMarks(history), [history]);
  const columns = useMemo(() => monthColumns(history, today), [history, today]);
  const groups = [...columns].reverse().filter((column) => column.items.length > 0);

  return (
    <Card label={`Timeline (${history.length})`}>
      {history.length === 0 ? (
        <p className="mt-1 text-base text-muted">No requests on this unit.</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">
            Every request on {unitTag} and its accessories in the last 12 months, newest first.
          </p>

          <nav aria-label="Requests by month" className="mt-4">
            <ol
              className="grid gap-0.5"
              style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}
            >
              {columns.map((column, index) => {
                // The year goes under January; under the first month too, unless January is right next to it.
                const showYear = column.label === "Jan" || (index === 0 && columns[1]?.label !== "Jan");
                const content = (
                  <>
                    <span className="flex min-h-16 flex-wrap-reverse content-start justify-center gap-1 px-0.5">
                      {column.items.map((request) => (
                        <Dot key={request.request_no} kind={kindOf(request, marks.get(request.request_no))} />
                      ))}
                    </span>
                    <span className="mt-1 text-xs text-muted">{column.label}</span>
                    <span className="h-3 text-[10px] leading-3 text-muted/70">
                      {showYear ? column.year : ""}
                    </span>
                  </>
                );
                return (
                  <li key={column.key} className="min-w-0">
                    {column.items.length > 0 ? (
                      <a
                        href={`#month-${column.key}`}
                        aria-label={`${monthTitle(column)}: ${column.items.length} ${column.items.length === 1 ? "request" : "requests"}`}
                        className="flex h-full min-h-11 flex-col items-center justify-end rounded-lg py-1 transition-colors hover:bg-page focus-visible:outline-2 focus-visible:outline-navy"
                      >
                        {content}
                      </a>
                    ) : (
                      <div className="flex h-full min-h-11 flex-col items-center justify-end py-1">
                        {content}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-xs text-muted">
              {LEGEND.map((item) => (
                <li key={item.kind} className="flex items-center gap-1.5">
                  <Dot kind={item.kind} size="size-2" />
                  {item.label}
                </li>
              ))}
            </ul>
          </nav>

          <div className="mt-5 flex flex-col gap-6">
            {groups.map((column) => (
              <section
                key={column.key}
                id={`month-${column.key}`}
                aria-labelledby={`title-${column.key}`}
                className="scroll-mt-20"
              >
                <h3 id={`title-${column.key}`} className="text-sm font-medium text-navy">
                  {monthTitle(column)}
                  <span className="ml-2 font-normal text-muted">
                    {column.items.length} {column.items.length === 1 ? "request" : "requests"}
                  </span>
                </h3>
                <ol className="relative mt-3 flex flex-col gap-3 before:absolute before:top-2 before:bottom-2 before:left-[7px] before:w-0.5 before:rounded-full before:bg-line">
                  {column.items.map((request) => {
                    const mark = marks.get(request.request_no);
                    const kind = kindOf(request, mark);
                    return (
                      <li key={request.request_no} className="relative flex gap-3">
                        <span className="relative z-[1] mt-4 flex w-4 shrink-0 justify-center bg-card">
                          <Dot kind={kind} size="size-3" />
                        </span>
                        <Link
                          href={`/requests/${request.request_no}`}
                          className="flex min-h-14 min-w-0 flex-1 flex-col gap-1.5 rounded-xl border border-line p-3 transition-colors hover:border-navy/40 hover:bg-page focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
                        >
                          <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                            <span className="flex items-baseline gap-2">
                              <span className="text-base font-medium text-navy">{request.request_no}</span>
                              <span className="text-sm text-muted">{formatDate(request.request_date)}</span>
                            </span>
                            <span className="flex items-center gap-2">
                              <StatusChip status={request.status} />
                              <PriorityChip priority={request.priority} />
                            </span>
                          </span>
                          <span className="text-base text-ink">{sentenceCase(request.work_description)}</span>
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                            {request.tag_no}
                            {kind === "service" ? <span className={MARK_CHIP}>Service</span> : null}
                            {mark?.kind === "repeat" ? (
                              <span className={MARK_CHIP}>
                                Repeat fault · {mark.days} {mark.days === 1 ? "day" : "days"} since{" "}
                                {mark.after}
                              </span>
                            ) : null}
                            {mark?.kind === "duplicate" ? (
                              <span className={MARK_CHIP}>Duplicate of {mark.of}</span>
                            ) : null}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}
