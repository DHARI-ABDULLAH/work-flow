"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Skeleton } from "@/components/Card";
import { CoverChip, PriorityChip, RunningStatus, StatusChip } from "@/components/Chips";
import { SearchBox } from "@/components/SearchBox";
import { Segments } from "@/components/Segments";
import {
  coverSentence,
  groupEquipment,
  unitHints,
  type CoverFilter,
  type EquipmentGroup,
} from "@/lib/equipment";
import { formatDate, sentenceCase } from "@/lib/format";
import { useLive } from "@/lib/live";
import { listEquipment, listRequests } from "@/lib/requests";
import type { RoleId } from "@/lib/roles";
import { indexItem, matchesSearch, searchTerms } from "@/lib/search";
import { useStoredText } from "@/lib/stored-text";
import type { EquipmentRow } from "@/lib/types";
import type { WorkItem } from "@/lib/work";

const LIVE_TABLES = ["equipment", "requests"] as const;

/** The ten equipment with their three units, the running status of each, and the standby cover. */
export function EquipmentList({
  roleId,
  initialEquipment,
  initialRequests,
}: {
  roleId: RoleId;
  initialEquipment: EquipmentRow[];
  /** null = the requests could not be read yet; they are read again. */
  initialRequests: WorkItem[] | null;
}) {
  // Starts with what the server loaded, then follows changes made on other phones.
  const [equipment, setEquipment] = useState(initialEquipment);
  const [requests, setRequests] = useState(initialRequests);
  useLive("equipment", LIVE_TABLES, async () => {
    const [latestEquipment, latestRequests] = await Promise.all([listEquipment(), listRequests(roleId)]);
    if (latestEquipment.ok) setEquipment(latestEquipment.data);
    if (latestRequests.ok) setRequests(latestRequests.data);
  });

  const [filter, setFilter] = useState<CoverFilter>("all");
  // Kept when a unit is opened and the person comes back.
  const [query, setQuery] = useStoredText(`wf-equipment-search-${roleId}`);

  const terms = useMemo(() => searchTerms(query), [query]);
  const searching = terms.length > 0;

  const groups = useMemo(() => groupEquipment(equipment), [equipment]);
  const requestsOf = useMemo(() => {
    const map = new Map<string, WorkItem[]>();
    for (const request of requests ?? [])
      map.set(request.equipment, [...(map.get(request.equipment) ?? []), request]);
    return map;
  }, [requests]);

  // The search finds an equipment by its name, its units, its accessory tags
  // and the number of any request on it.
  const index = useMemo(
    () =>
      groups.map((group) =>
        indexItem(group, [
          group.name,
          ...group.units.flatMap((unit) => [
            unit.tag_no,
            ...unit.accessories.flatMap((accessory) => [accessory.tag_no, accessory.description]),
          ]),
          ...(requestsOf.get(group.name) ?? []).map((request) => request.request_no),
        ]),
      ),
    [groups, requestsOf],
  );

  const counts = useMemo(
    () => ({
      all: groups.length,
      NONE: groups.filter((group) => group.cover === "NONE").length,
      SPARE_DOWN: groups.filter((group) => group.cover === "SPARE_DOWN").length,
      FULL: groups.filter((group) => group.cover === "FULL").length,
    }),
    [groups],
  );

  const visible = useMemo(
    () =>
      index
        .filter(
          (entry) =>
            (filter === "all" || entry.item.cover === filter) && (!searching || matchesSearch(entry, terms)),
        )
        .map((entry) => entry.item),
    [index, filter, searching, terms],
  );

  return (
    <>
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-4">
        <div className="md:flex-1">
          <SearchBox value={query} onChange={setQuery} placeholder="Search equipment, unit, tag or request" />
        </div>
        <div className="md:w-[34rem]">
          <Segments
            label="Show"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All", count: counts.all },
              { value: "NONE", label: "No standby", count: counts.NONE },
              { value: "SPARE_DOWN", label: "Spare unit down", count: counts.SPARE_DOWN },
              { value: "FULL", label: "Full cover", count: counts.FULL },
            ]}
          />
        </div>
      </div>

      <p aria-live="polite" className="text-sm text-muted">
        {filter === "all" && !searching
          ? `${groups.length} equipment`
          : `${visible.length} of ${groups.length} equipment`}
        {searching ? ` for “${query.trim()}”` : ""}
      </p>

      {visible.length === 0 && searching && requests === null ? (
        // A request number may be what was typed: wait for the requests before saying "nothing found".
        <div role="status" aria-label="Searching" className="rounded-2xl border border-line bg-card p-4">
          <Skeleton className="h-4 w-3/5" />
          <Skeleton className="mt-3 h-3 w-2/5" />
        </div>
      ) : visible.length === 0 ? (
        <p className="rounded-2xl border border-line bg-card p-4 text-base text-muted">
          {searching
            ? "Nothing found. Try an equipment name, a unit, a tag or a request number."
            : "No equipment matches this filter."}
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
          {visible.map((group) => {
            const found = searching
              ? unitHints(group, requestsOf.get(group.name) ?? [], terms)
              : { hints: [], more: 0 };
            return (
              <li key={group.name} className="flex">
                <EquipmentCard
                  group={group}
                  hints={found.hints}
                  more={found.more}
                  recent={requests === null ? null : latestRequests(requestsOf.get(group.name) ?? [])}
                />
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/** The newest few requests on an equipment, for the short timeline on its card. */
function latestRequests(requests: WorkItem[], limit = 3): WorkItem[] {
  return [...requests]
    .sort(
      (a, b) =>
        b.last_update.localeCompare(a.last_update) ||
        b.request_no.localeCompare(a.request_no, "en", { numeric: true }),
    )
    .slice(0, limit);
}

function EquipmentCard({
  group,
  hints,
  more,
  recent,
}: {
  group: EquipmentGroup;
  hints: { key: string; label: string; detail: string; unit: string }[];
  more: number;
  /** null while the requests are still being read. */
  recent: WorkItem[] | null;
}) {
  return (
    <section className="w-full rounded-2xl border border-line bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-medium text-navy">{sentenceCase(group.name)}</h2>
          <p className="text-sm text-muted">
            {group.unitsLeft} of {group.units.length} units available
          </p>
        </div>
        <CoverChip cover={group.cover} />
      </div>

      <ul className="mt-3 divide-y divide-line">
        {group.units.map((unit) => (
          <li key={unit.tag_no}>
            <Link
              href={`/equipment/${unit.tag_no}`}
              className="flex min-h-12 items-center justify-between gap-3 py-2 transition-colors hover:bg-page active:bg-page focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
            >
              <span className="text-base text-ink">{unit.tag_no}</span>
              <span className="flex items-center gap-2">
                <RunningStatus status={unit.running_status} />
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  className="size-4 text-muted"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M7.5 4.5 13 10l-5.5 5.5" />
                </svg>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex items-start gap-2">
        {group.priority ? <PriorityChip priority={group.priority} /> : null}
        <p className="text-sm text-muted">{coverSentence(group)}</p>
      </div>

      <div className="mt-3 border-t border-line pt-3">
        <p className="text-xs text-muted">Requests on this equipment</p>
        {recent === null ? (
          <div role="status" aria-label="Loading requests" className="mt-2 flex flex-col gap-2">
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-4 w-3/5" />
          </div>
        ) : recent.length === 0 ? (
          <p className="mt-1 text-sm text-muted">No requests yet.</p>
        ) : (
          <ol className="relative mt-1 before:absolute before:top-5 before:bottom-5 before:left-[5px] before:w-0.5 before:rounded-full before:bg-line">
            {recent.map((request) => (
              <li key={request.request_no}>
                <Link
                  href={`/requests/${request.request_no}`}
                  className="relative flex min-h-11 items-center gap-3 rounded-lg py-1.5 transition-colors hover:bg-page focus-visible:outline-2 focus-visible:outline-navy"
                >
                  <span
                    aria-hidden="true"
                    className="relative z-[1] size-3 shrink-0 rounded-full border-2 border-navy bg-card"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-navy">{request.request_no}</span>
                      <StatusChip status={request.status} />
                    </span>
                    <span className="block text-xs text-muted">
                      {sentenceCase(request.work_description)} · {formatDate(request.last_update)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </div>

      {hints.length > 0 ? (
        <div className="mt-3 border-t border-line pt-3">
          <p className="text-xs text-muted">Found on</p>
          <ul>
            {hints.map((hint) => (
              <li key={hint.key}>
                <Link
                  href={`/equipment/${hint.unit}`}
                  className="flex min-h-11 flex-col justify-center py-1 transition-colors hover:bg-page active:bg-page"
                >
                  <span className="text-base font-medium text-navy">{hint.label}</span>
                  <span className="text-sm text-muted">{hint.detail}</span>
                </Link>
              </li>
            ))}
          </ul>
          {more > 0 ? <p className="text-sm text-muted">+{more} more</p> : null}
        </div>
      ) : null}
    </section>
  );
}
