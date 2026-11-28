"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AdvicePanel } from "@/components/AdvicePanel";
import { Card, Notice, SectionSkeleton } from "@/components/Card";
import { Chevron } from "@/components/Chevron";
import { CoverChip, OverdueChip, PriorityChip, RunningStatus, StatusChip } from "@/components/Chips";
import { unitInputs } from "@/lib/advisor/inputs";
import type { SavedAdvice } from "@/lib/advisor/types";
import { groupEquipment, repeatFaults, unitSentence, type HistoryItem } from "@/lib/equipment";
import { formatDate, requestNumber, sentenceCase, todayInKuwait } from "@/lib/format";
import { useLive } from "@/lib/live";
import { listEquipment, listUnitRequests } from "@/lib/requests";
import type { RoleId } from "@/lib/roles";
import { serviceStatus } from "@/lib/service";
import type { EquipmentRow } from "@/lib/types";

/** history is null until the requests of the unit have been read. */
type Data = { equipment: EquipmentRow[]; history: HistoryItem[] | null };

const LIVE_TABLES = ["equipment", "requests"] as const;

/** One unit: its status and cover, service dates, repeat faults and the history of its requests. */
export function UnitView({
  roleId,
  unitTag,
  initial,
  initialAdvice,
  model,
}: {
  roleId: RoleId;
  unitTag: string;
  initial: Data;
  /** The newest saved AI answer for this role and unit: null = none saved, undefined = not read yet. */
  initialAdvice: SavedAdvice | null | undefined;
  /** The model the AI advice asks (its API id). */
  model: string;
}) {
  // Starts with what the server loaded, then follows changes made on other phones.
  const [data, setData] = useState(initial);
  // A read of the history that failed while there is still nothing to show.
  const [historyFailed, setHistoryFailed] = useState(false);
  useLive(`unit-${unitTag}`, LIVE_TABLES, async () => {
    const [equipment, history] = await Promise.all([listEquipment(), listUnitRequests(unitTag)]);
    setHistoryFailed(!history.ok);
    setData((current) => ({
      equipment: equipment.ok ? equipment.data : current.equipment,
      history: history.ok ? history.data : current.history,
    }));
  });

  const groups = useMemo(() => groupEquipment(data.equipment), [data.equipment]);
  // Newest first.
  const history = useMemo(
    () =>
      data.history &&
      [...data.history].sort(
        (a, b) =>
          b.request_date.localeCompare(a.request_date) || requestNumber(b.request_no) - requestNumber(a.request_no),
      ),
    [data.history],
  );
  const repeats = useMemo(() => (history ? repeatFaults(history) : null), [history]);
  const inputs = useMemo(() => (history ? unitInputs(unitTag, history) : null), [history, unitTag]);

  const group = groups.find((candidate) => candidate.units.some((unit) => unit.tag_no === unitTag));
  const unit = group?.units.find((candidate) => candidate.tag_no === unitTag);
  if (!group || !unit) return <Notice title={`Unit ${unitTag} was not found.`} />;

  const service = serviceStatus(unit, todayInKuwait());

  return (
    <>
      <Card>
        <p className="text-base font-medium text-navy">{unit.tag_no}</p>
        <h1 className="mt-1 text-xl leading-snug font-medium text-ink">{sentenceCase(group.name)}</h1>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <RunningStatus status={unit.running_status} />
          <CoverChip cover={group.cover} />
        </div>
        <div className="mt-3 flex items-start gap-2">
          {group.priority && unit.running_status === "OUT OF SERVICE" ? (
            <PriorityChip priority={group.priority} />
          ) : null}
          <p className="text-sm text-muted">{unitSentence(group, unit)}</p>
        </div>
        <p className="mt-2 text-sm text-muted">
          {group.unitsLeft} of {group.units.length} units available · {unit.accessories.length} accessories
        </p>
      </Card>

      <Card label="Service">
        <dl className="mt-1 divide-y divide-line">
          <Row
            label="Last service"
            value={service.last ? formatDate(service.last) : "No service in the last 12 months"}
          />
          <Row
            label="Next service"
            value={
              <span className="flex flex-col items-end gap-1">
                <span>{service.next ? formatDate(service.next) : service.dueNow ? "Due now" : "Not planned"}</span>
                {service.overdueDays !== null ? <OverdueChip days={service.overdueDays} /> : null}
                {service.dueNow ? <OverdueChip days={null} /> : null}
              </span>
            }
          />
          <Row
            label="Service every"
            value={unit.service_every_months ? `${unit.service_every_months} months` : "Not set"}
          />
        </dl>
      </Card>

      {repeats === null ? (
        <SectionSkeleton label="Repeat faults" failed={historyFailed} />
      ) : (
      <Card label={`Repeat faults (${repeats.length})`}>
        {repeats.length === 0 ? (
          <p className="mt-1 text-base text-muted">No repeat faults on this unit.</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted">
              The same fault on the same tag, raised again after the earlier request was done.
            </p>
            <ul className="mt-2 divide-y divide-line">
              {repeats.map((fault) => (
                <li key={`${fault.tag}-${fault.description}`} className="py-3">
                  <p className="text-base text-ink">{sentenceCase(fault.description)}</p>
                  <p className="text-sm text-muted">
                    {fault.tag} · {fault.requests.length} times
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    Days between repeats: {fault.gaps.join(", ")} (average {fault.average})
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {fault.requests.map((request) => (
                      <Link
                        key={request.request_no}
                        href={`/requests/${request.request_no}`}
                        className="inline-flex min-h-11 items-center rounded-full border border-line px-3 text-sm text-navy transition-colors active:bg-page"
                      >
                        {request.request_no}
                      </Link>
                    ))}
                  </div>
                  {fault.duplicates.length > 0 ? (
                    <ul className="mt-1 flex flex-col">
                      {fault.duplicates.map((duplicate) => (
                        <li key={duplicate.request_no}>
                          <Link
                            href={`/requests/${duplicate.request_no}`}
                            className="flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted transition-colors active:text-navy"
                          >
                            <span className="inline-flex shrink-0 items-center rounded-full bg-page px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-muted">
                              Duplicate
                            </span>
                            <span className="text-navy">{duplicate.request_no}</span>
                            <span>duplicate of {duplicate.of}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
      )}

      <AdvicePanel
        roleId={roleId}
        unit={unitTag}
        initial={initialAdvice}
        title="AI advice"
        intro={`Advice for ${unitTag} only, from its history, service and parts.`}
        inputs={inputs}
        model={model}
      />

      {history === null ? (
        <SectionSkeleton label="History" rows={4} failed={historyFailed} />
      ) : (
      <Card label={`History (${history.length})`}>
        {history.length === 0 ? (
          <p className="mt-1 text-base text-muted">No requests on this unit.</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted">
              Every request on {unit.tag_no} and its accessories in the last 12 months, newest first.
            </p>
            <ul className="mt-2 divide-y divide-line">
              {history.map((request) => (
                <li key={request.request_no}>
                  <Link
                    href={`/requests/${request.request_no}`}
                    className="flex min-h-14 items-center gap-3 py-3 transition-colors active:bg-page"
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <span className="text-base font-medium text-navy">{request.request_no}</span>
                        <span className="flex items-center gap-2">
                          <StatusChip status={request.status} />
                          <PriorityChip priority={request.priority} />
                        </span>
                      </span>
                      <span className="text-base text-ink">{sentenceCase(request.work_description)}</span>
                      <span className="text-sm text-muted">
                        {request.tag_no} · {formatDate(request.request_date)}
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
      )}
    </>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-right text-base text-ink">{value}</dd>
    </div>
  );
}
