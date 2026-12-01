"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Chevron } from "@/components/Chevron";
import { PriorityChip, StatusChip } from "@/components/Chips";
import { ExportButton } from "@/components/ExportButton";
import { SearchBox } from "@/components/SearchBox";
import { formatDate, sentenceCase } from "@/lib/format";
import { useLive } from "@/lib/live";
import { listRequests } from "@/lib/requests";
import type { RoleId } from "@/lib/roles";
import { buildSearchIndex, isExactRequestNumber, matchesSearch, searchTerms } from "@/lib/search";
import { useStoredText } from "@/lib/stored-text";
import {
  DEFAULT_TILE,
  PRIORITIES,
  PRIORITY_LABEL,
  STATUSES,
  TILES,
  matchesStatus,
  nextStep,
  sortForWork,
  type PriorityFilter,
  type StatusFilter,
  type WorkItem,
} from "@/lib/work";

const LIVE_TABLES = ["requests", "equipment"] as const;

/** From 768px the count tiles are one row: as many columns as there are tiles. */
const TILE_COLUMNS: Record<number, string> = {
  3: "md:grid-cols-3",
  4: "md:grid-cols-4",
  5: "md:grid-cols-5",
};

export function WorkList({ roleId, requests: initial }: { roleId: RoleId; requests: WorkItem[] }) {
  const tiles = TILES[roleId];
  // Starts with what the server loaded, then follows changes made on other phones.
  const [requests, setRequests] = useState(initial);
  useLive(`work-${roleId}`, LIVE_TABLES, async () => {
    const latest = await listRequests(roleId);
    if (latest.ok) setRequests(latest.data);
  });

  // The tile of the list. null = not chosen yet: the person's own work.
  const [chosenTile, setChosenTile] = useState<string | null>(null);
  // A search looks in all statuses, so it ignores the tile above. Only a tile tapped
  // during the search narrows it; clearing the search forgets that.
  const [searchTile, setSearchTile] = useState<string | null>(null);
  // null = not chosen: Open, or All while searching.
  const [chosenStatus, setChosenStatus] = useState<StatusFilter | null>(null);
  const [priority, setPriority] = useState<PriorityFilter>("all");
  // Kept when a request is opened and the person comes back.
  const [query, setQuery] = useStoredText(`wf-work-search-${roleId}`);

  const terms = useMemo(() => searchTerms(query), [query]);
  const searching = terms.length > 0;
  const status: StatusFilter = chosenStatus ?? (searching ? "all" : "open");

  const sorted = useMemo(() => sortForWork(requests), [requests]);
  const searchIndex = useMemo(() => buildSearchIndex(sorted), [sorted]);
  const counts = useMemo(
    () =>
      tiles.map((tile) => {
        const matching = requests.filter(tile.match);
        return tile.count ? tile.count(matching) : matching.length;
      }),
    [tiles, requests],
  );

  // The selected tile. A Status other than Open shows more than a tile can, so no
  // tile is selected then.
  const activeTileId = searching ? searchTile : chosenStatus !== null ? null : (chosenTile ?? DEFAULT_TILE);
  const activeTile = tiles.find((tile) => tile.id === activeTileId) ?? null;
  const visible = useMemo(() => {
    const found = searchIndex
      .filter(
        (entry) =>
          (!searching || matchesSearch(entry, terms)) &&
          (!activeTile || activeTile.match(entry.item)) &&
          matchesStatus(entry.item, status) &&
          (priority === "all" || entry.item.priority === priority),
      )
      .map((entry) => entry.item);
    // Someone who types a request number wants that request first.
    return searching
      ? [...found].sort(
          (a, b) => Number(isExactRequestNumber(b, terms)) - Number(isExactRequestNumber(a, terms)),
        )
      : found;
  }, [searchIndex, searching, terms, activeTile, status, priority]);

  function changeQuery(value: string) {
    setQuery(value);
    if (value.trim() === "") setSearchTile(null);
  }

  function chooseTile(id: string) {
    if (activeTileId === id) return;
    // A tile is a fresh view of open work: start from the default filters.
    setChosenTile(id);
    if (searching) setSearchTile(id);
    setChosenStatus(null);
    setPriority("all");
  }

  function chooseStatus(next: StatusFilter) {
    if (next === "open") {
      setChosenStatus(null);
      return;
    }
    // Tiles only show open work, so another Status leaves no tile selected.
    setChosenStatus(next);
    setChosenTile(null);
    setSearchTile(null);
  }

  return (
    <>
      <div
        role="radiogroup"
        aria-label="Show"
        className={`grid gap-3 md:gap-4 ${tiles.length <= 3 ? "grid-cols-3" : "grid-cols-2"} ${TILE_COLUMNS[tiles.length] ?? "md:grid-cols-4"}`}
      >
        {tiles.map((tile, index) => {
          const selected = tile.id === activeTileId;
          // With 5 tiles in two columns the last one takes the whole row.
          const wide = tiles.length > 3 && tiles.length % 2 === 1 && index === tiles.length - 1;
          return (
            <button
              key={tile.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => chooseTile(tile.id)}
              className={`flex flex-col items-start justify-between rounded-2xl border p-3 text-left transition-colors ${
                tiles.length <= 3 ? "min-h-24" : "min-h-20"
              } ${wide ? "col-span-2 md:col-span-1" : ""} md:min-h-28 md:p-4 ${
                selected
                  ? "border-navy bg-navy text-white"
                  : "border-line bg-card text-navy hover:border-navy/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
              }`}
            >
              <span className="text-3xl leading-none font-medium tabular-nums md:text-4xl">
                {counts[index]}
              </span>
              <span
                className={`mt-2 text-xs leading-snug md:text-sm ${selected ? "text-white/80" : "text-muted"}`}
              >
                {tile.label}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end md:gap-4 lg:flex-nowrap">
        <div className="md:w-full lg:w-auto lg:flex-1">
          <SearchBox value={query} onChange={changeQuery} placeholder="Search request, tag or description" />
        </div>
        <div className="grid grid-cols-2 gap-3 md:flex md:gap-4">
          <Select
            label="Status"
            value={status}
            onChange={(value) => chooseStatus(value as StatusFilter)}
            options={[
              { value: "open", label: "Open" },
              ...STATUSES.map((value) => ({ value, label: value })),
              { value: "all", label: "All" },
            ]}
          />
          <Select
            label="Priority"
            value={priority}
            onChange={(value) => setPriority(value as PriorityFilter)}
            options={[
              { value: "all", label: "All" },
              ...PRIORITIES.map((value) => ({ value, label: PRIORITY_LABEL[value] })),
            ]}
          />
        </div>
        <div className="md:ml-auto lg:ml-0">
          <ExportButton
            kind="requests"
            ids={visible.map((request) => request.request_no)}
            filters={[
              activeTile?.label,
              `Status ${status === "open" ? "Open" : status === "all" ? "All" : status}`,
              `Priority ${priority === "all" ? "All" : PRIORITY_LABEL[priority]}`,
              searching ? `search '${query.trim()}'` : null,
            ]
              .filter(Boolean)
              .join(", ")}
            singular="request"
            plural="requests"
          />
        </div>
      </div>

      <p aria-live="polite" className="text-sm text-muted">
        {visible.length} {visible.length === 1 ? "request" : "requests"}
        {searching ? ` for “${query.trim()}”` : ""}
        {activeTile ? ` · ${activeTile.label}` : ""}
      </p>

      {visible.length === 0 ? (
        <p className="rounded-2xl border border-line bg-card p-4 text-base text-muted">
          {searching
            ? "Nothing found. Try a request number, a tag, or part of the description."
            : "No requests match these filters."}
        </p>
      ) : (
        <>
          <ul className="grid gap-3 md:grid-cols-2 md:gap-4 lg:hidden">
            {visible.map((request) => (
              <li key={request.request_no} className="flex">
                <RequestCard request={request} />
              </li>
            ))}
          </ul>
          <RequestTable requests={visible} />
        </>
      )}
    </>
  );
}

/** The whole table: from 1024px wide. Every row opens its request. */
function RequestTable({ requests }: { requests: WorkItem[] }) {
  const router = useRouter();
  return (
    <div className="hidden overflow-hidden rounded-2xl border border-line bg-card lg:block">
      <table className="w-full table-fixed border-collapse text-left text-sm">
        <caption className="sr-only">Requests</caption>
        <thead className="bg-page text-xs text-muted">
          <tr>
            <th scope="col" className="w-24 px-4 py-3 font-medium">
              Request
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Description
            </th>
            <th scope="col" className="w-28 px-4 py-3 font-medium">
              Tag
            </th>
            <th scope="col" className="w-40 px-4 py-3 font-medium">
              Status
            </th>
            <th scope="col" className="w-24 px-4 py-3 font-medium">
              Priority
            </th>
            <th scope="col" className="w-36 px-4 py-3 font-medium">
              Next step
            </th>
            <th scope="col" className="w-32 px-4 py-3 font-medium">
              Last update
            </th>
          </tr>
        </thead>
        <tbody>
          {requests.map((request) => (
            <tr
              key={request.request_no}
              onClick={(event) => {
                // The link in the first cell handles its own click; the rest of the row does the same.
                if (!(event.target as HTMLElement).closest("a"))
                  router.push(`/requests/${request.request_no}`);
              }}
              className="cursor-pointer border-t border-line transition-colors hover:bg-page"
            >
              <td className="p-0">
                <Link
                  href={`/requests/${request.request_no}`}
                  className="flex min-h-14 items-center rounded px-4 font-medium text-navy hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
                >
                  {request.request_no}
                </Link>
              </td>
              <td className="px-4 py-3.5 text-ink">{sentenceCase(request.work_description)}</td>
              <td className="px-4 py-3.5 text-muted">{request.tag_no}</td>
              <td className="px-4 py-3.5">
                <StatusChip status={request.status} />
              </td>
              <td className="px-4 py-3.5">
                <PriorityChip priority={request.priority} />
              </td>
              <td className="px-4 py-3.5 text-muted">{nextStep(request).replace(/^Next step: /, "")}</td>
              <td className="px-4 py-3.5 whitespace-nowrap text-muted">{formatDate(request.last_update)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RequestCard({ request }: { request: WorkItem }) {
  return (
    <Link
      href={`/requests/${request.request_no}`}
      className="flex w-full items-center gap-3 rounded-2xl border border-line bg-card p-4 transition-colors hover:border-navy/40 hover:bg-page active:bg-page focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className="text-base font-medium text-navy">{request.request_no}</span>
          <span className="flex items-center gap-2">
            <StatusChip status={request.status} />
            <PriorityChip priority={request.priority} />
          </span>
        </div>
        <p className="mt-2 text-base text-ink">{sentenceCase(request.work_description)}</p>
        <p className="mt-2 text-sm text-muted">
          {request.tag_no} · {nextStep(request)}
        </p>
      </div>
      <Chevron />
    </Link>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="flex flex-col gap-1 md:w-48">
      <span className="text-xs text-muted">{label}</span>
      <span className="relative">
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="min-h-11 w-full appearance-none rounded-xl border border-line bg-card py-2 pr-9 pl-3 text-base text-ink transition-colors hover:border-navy/40 focus:border-navy focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 7.5 10 12.5 15 7.5" />
        </svg>
      </span>
    </label>
  );
}
