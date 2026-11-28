"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { PriorityChip, StatusChip } from "@/components/Chips";
import { sentenceCase } from "@/lib/format";
import { useLive } from "@/lib/live";
import { listRequests } from "@/lib/requests";
import type { RoleId } from "@/lib/roles";
import { buildSearchIndex, isExactRequestNumber, matchesSearch, searchTerms } from "@/lib/search";
import { useStoredText } from "@/lib/stored-text";
import {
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

  const [tileId, setTileId] = useState<string | null>(null);
  // null = not chosen: Open, or All while searching so a closed request can be found.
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

  const activeTile = tiles.find((tile) => tile.id === tileId) ?? null;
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

  function chooseTile(id: string) {
    if (tileId === id) {
      setTileId(null);
      return;
    }
    // A tile is a fresh view of open work: start from the default filters.
    setTileId(id);
    setChosenStatus(null);
    setPriority("all");
  }

  function chooseStatus(next: StatusFilter) {
    setChosenStatus(next);
    // Tiles only count open work, so a closed status cannot be combined with one.
    if (next === "Done" || next === "Cancelled") setTileId(null);
  }

  return (
    <>
      <div className="grid grid-cols-3 gap-3">
        {tiles.map((tile, index) => {
          const selected = tile.id === tileId;
          return (
            <button
              key={tile.id}
              type="button"
              aria-pressed={selected}
              onClick={() => chooseTile(tile.id)}
              className={`flex min-h-24 flex-col items-start justify-between rounded-2xl border p-3 text-left transition-colors ${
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

      <SearchBox value={query} onChange={setQuery} />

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

function SearchBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);

  function clear() {
    onChange("");
    inputRef.current?.focus();
  }

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        inputRef.current?.blur(); // closes the phone keyboard
      }}
      className="relative"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="9" cy="9" r="5.5" />
        <path d="m13.2 13.2 3.3 3.3" />
      </svg>
      <input
        ref={inputRef}
        type="text"
        role="searchbox"
        aria-label="Search request, tag or description"
        placeholder="Search request, tag or description"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") onChange("");
        }}
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        className="min-h-12 w-full rounded-xl border border-line bg-card py-2 pr-12 pl-11 text-base text-ink transition-colors placeholder:text-muted/70 focus:border-navy focus:outline-none"
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={clear}
          className="absolute top-1/2 right-0 flex size-12 -translate-y-1/2 items-center justify-center text-muted transition-colors active:text-navy"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            <path d="m5 5 10 10M15 5 5 15" />
          </svg>
        </button>
      ) : null}
    </form>
  );
}

function RequestCard({ request }: { request: WorkItem }) {
  return (
    <Link
      href={`/requests/${request.request_no}`}
      className="block rounded-2xl border border-line bg-card p-4 transition-colors active:bg-page"
    >
      <div className="flex items-center justify-between gap-3">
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
