"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Chevron } from "@/components/Chevron";
import { Skeleton } from "@/components/Card";
import { BelowMinimumChip } from "@/components/Chips";
import { SearchBox } from "@/components/SearchBox";
import { Segments } from "@/components/Segments";
import { sentenceCase } from "@/lib/format";
import { useLive } from "@/lib/live";
import { listPartRequests, listParts } from "@/lib/requests";
import type { RoleId } from "@/lib/roles";
import { isExactPartCode, matchesAnyTerm, matchesSearch, searchTerms } from "@/lib/search";
import { useStoredText } from "@/lib/stored-text";
import {
  buildStockIndex,
  isBelowMinimum,
  matchesStockFilter,
  type PartRequest,
  type StockEntry,
  type StockFilter,
} from "@/lib/stock";
import type { PartRow } from "@/lib/types";

const LIVE_TABLES = ["spare_parts", "requests"] as const;

/** The 22 spare parts. Opening one shows the requests that hold it or wait for it. */
export function StockList({
  roleId,
  initialParts,
  initialRequests,
}: {
  roleId: RoleId;
  initialParts: PartRow[];
  /** null = the requests could not be read yet; they are read again. */
  initialRequests: PartRequest[] | null;
}) {
  // Starts with what the server loaded, then follows changes made on other phones.
  const [parts, setParts] = useState(initialParts);
  const [requests, setRequests] = useState(initialRequests);
  useLive("stock", LIVE_TABLES, async () => {
    const [latestParts, latestRequests] = await Promise.all([listParts(), listPartRequests()]);
    if (latestParts.ok) setParts(latestParts.data);
    if (latestRequests.ok) setRequests(latestRequests.data);
  });

  const [filter, setFilter] = useState<StockFilter>("all");
  // Kept when a part is opened and the person comes back.
  const [query, setQuery] = useStoredText(`wf-stock-search-${roleId}`);

  const terms = useMemo(() => searchTerms(query), [query]);
  const searching = terms.length > 0;

  const index = useMemo(() => buildStockIndex(parts, requests ?? []), [parts, requests]);
  const counts = useMemo(
    () => ({
      all: parts.length,
      below: parts.filter((part) => matchesStockFilter(part, "below")).length,
      reserved: parts.filter((part) => matchesStockFilter(part, "reserved")).length,
      order: parts.filter((part) => matchesStockFilter(part, "order")).length,
    }),
    [parts],
  );

  const visible = useMemo(() => {
    const found = index.filter(
      (entry) => matchesStockFilter(entry.item, filter) && (!searching || matchesSearch(entry, terms)),
    );
    // Someone who types a part code wants that part first.
    return searching
      ? [...found].sort(
          (a, b) =>
            Number(isExactPartCode(b.item.part_no, terms)) - Number(isExactPartCode(a.item.part_no, terms)),
        )
      : found;
  }, [index, filter, searching, terms]);

  return (
    <>
      <SearchBox value={query} onChange={setQuery} placeholder="Search part, request or equipment" />

      <Segments
        label="Show"
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: "All", count: counts.all },
          { value: "below", label: "Below minimum", count: counts.below },
          { value: "reserved", label: "Reserved", count: counts.reserved },
          { value: "order", label: "On order", count: counts.order },
        ]}
      />

      <p aria-live="polite" className="text-sm text-muted">
        {filter === "all" && !searching ? `${parts.length} parts` : `${visible.length} of ${parts.length} parts`}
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
            ? "Nothing found. Try a part code, a part name, a request number or a tag."
            : filter === "below"
              ? "No part is below its minimum stock."
              : "No parts match this filter."}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {visible.map((entry) => (
            <li key={entry.item.part_no}>
              <PartCard part={entry.item} hint={searching ? requestHint(entry, terms) : null} />
            </li>
          ))}
        </ul>
      )}

      <p className="text-sm text-muted">Below minimum means fewer in store than the minimum stock.</p>
    </>
  );
}

/** When a part was found through its requests, say which ones, so the match is clear. */
function requestHint(entry: StockEntry, terms: string[]): string | null {
  const matched = entry.related.filter((request) =>
    [request.request_no, request.tag_no, request.unit, request.equipment].some((text) => matchesAnyTerm(text, terms)),
  );
  if (matched.length === 0) return null;
  const shown = matched.slice(0, 3).map((request) => `${request.request_no} · ${request.tag_no}`);
  const more = matched.length - shown.length;
  return `Requests ${shown.join(", ")}${more > 0 ? ` +${more} more` : ""}`;
}

function PartCard({ part, hint }: { part: PartRow; hint: string | null }) {
  return (
    <Link
      href={`/stock/${part.part_no}`}
      className="flex items-center gap-3 rounded-2xl border border-line bg-card p-4 transition-colors active:bg-page"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-base font-medium text-navy">{sentenceCase(part.part_name)}</p>
            <p className="text-sm text-muted">{part.part_no}</p>
          </div>
          {isBelowMinimum(part) ? <BelowMinimumChip /> : null}
        </div>

        <dl className="mt-4 grid grid-cols-4 gap-2">
          <Figure label="In store" value={part.in_store} />
          <Figure label="Reserved" value={part.reserved} />
          <Figure label="Available" value={part.available} strong />
          <Figure label="Minimum" value={part.minimum_stock} />
        </dl>

        {part.on_order > 0 ? (
          <p className="mt-3 text-sm text-muted">{part.on_order} on order from supplier</p>
        ) : null}
        {hint ? <p className="mt-2 text-sm text-muted">{hint}</p> : null}
      </div>
      <Chevron />
    </Link>
  );
}

export function Figure({ label, value, strong = false }: { label: string; value: number; strong?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`mt-0.5 text-lg font-medium tabular-nums ${strong ? "text-navy" : "text-ink"}`}>{value}</dd>
    </div>
  );
}
