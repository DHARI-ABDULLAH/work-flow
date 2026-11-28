"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Chevron } from "@/components/Chevron";
import { PriorityChip, StatusChip } from "@/components/Chips";
import { SearchBox } from "@/components/SearchBox";
import { sentenceCase } from "@/lib/format";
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
        className={`grid gap-3 ${tiles.length <= 3 ? "grid-cols-3" : "grid-cols-2"}`}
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
              } ${wide ? "col-span-2" : ""} ${
                selected ? "border-navy bg-navy text-white" : "border-line bg-card text-navy"
              }`}
            >
              <span className="text-3xl leading-none font-medium tabular-nums">{counts[index]}</span>
              <span className={`mt-2 text-xs leading-snug ${selected ? "text-white/80" : "text-muted"}`}>
                {tile.label}
              </span>
            </button>
          );
        })}
      </div>

      <SearchBox value={query} onChange={changeQuery} placeholder="Search request, tag or description" />

      <div className="grid grid-cols-2 gap-3">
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
        <ul className="flex flex-col gap-3">
          {visible.map((request) => (
            <li key={request.request_no}>
              <RequestCard request={request} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function RequestCard({ request }: { request: WorkItem }) {
  return (
    <Link
      href={`/requests/${request.request_no}`}
      className="flex items-center gap-3 rounded-2xl border border-line bg-card p-4 transition-colors active:bg-page"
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
    <label className="flex flex-col gap-1">
      <span className="text-xs text-muted">{label}</span>
      <span className="relative">
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="min-h-11 w-full appearance-none rounded-xl border border-line bg-card py-2 pr-9 pl-3 text-base text-ink transition-colors focus:border-navy focus:outline-none"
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
