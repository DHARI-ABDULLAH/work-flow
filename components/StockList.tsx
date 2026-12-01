"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Chevron } from "@/components/Chevron";
import { Skeleton } from "@/components/Card";
import { BelowMinimumChip } from "@/components/Chips";
import { ExportButton } from "@/components/ExportButton";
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
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:gap-4 lg:flex-nowrap">
        <div className="md:w-full lg:w-auto lg:flex-1">
          <SearchBox value={query} onChange={setQuery} placeholder="Search part, request or equipment" />
        </div>
        <div className="md:w-[30rem]">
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
        </div>
        <div className="md:ml-auto lg:ml-0">
          <ExportButton
            kind="parts"
            ids={visible.map((entry) => entry.item.part_no)}
            filters={[
              `Show ${{ all: "All", below: "Below minimum", reserved: "Reserved", order: "On order" }[filter]}`,
              searching ? `search '${query.trim()}'` : null,
            ]
              .filter(Boolean)
              .join(", ")}
            singular="part"
            plural="parts"
          />
        </div>
      </div>

      <p aria-live="polite" className="text-sm text-muted">
        {filter === "all" && !searching
          ? `${parts.length} parts`
          : `${visible.length} of ${parts.length} parts`}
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
        <>
          <ul className="grid gap-3 md:grid-cols-2 md:gap-4 lg:hidden">
            {visible.map((entry) => (
              <li key={entry.item.part_no} className="flex">
                <PartCard part={entry.item} hint={searching ? requestHint(entry, terms) : null} />
              </li>
            ))}
          </ul>
          <PartTable entries={visible} hint={(entry) => (searching ? requestHint(entry, terms) : null)} />
        </>
      )}

      <p className="text-sm text-muted">Below minimum means fewer in store than the minimum stock.</p>
    </>
  );
}

/** When a part was found through its requests, say which ones, so the match is clear. */
function requestHint(entry: StockEntry, terms: string[]): string | null {
  const matched = entry.related.filter((request) =>
    [request.request_no, request.tag_no, request.unit, request.equipment].some((text) =>
      matchesAnyTerm(text, terms),
    ),
  );
  if (matched.length === 0) return null;
  const shown = matched.slice(0, 3).map((request) => `${request.request_no} · ${request.tag_no}`);
  const more = matched.length - shown.length;
  return `Requests ${shown.join(", ")}${more > 0 ? ` +${more} more` : ""}`;
}

/** The whole table: from 1024px wide. Every row opens its part. */
function PartTable({ entries, hint }: { entries: StockEntry[]; hint: (entry: StockEntry) => string | null }) {
  const router = useRouter();
  const number = "px-4 py-3.5 text-right tabular-nums";
  return (
    <div className="hidden overflow-hidden rounded-2xl border border-line bg-card lg:block">
      <table className="w-full table-fixed border-collapse text-left text-sm">
        <caption className="sr-only">Spare parts</caption>
        <thead className="bg-page text-xs text-muted">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">
              Part
            </th>
            <th scope="col" className="w-24 px-4 py-3 font-medium">
              Code
            </th>
            <th scope="col" className="w-24 px-4 py-3 text-right font-medium">
              In store
            </th>
            <th scope="col" className="w-24 px-4 py-3 text-right font-medium">
              Reserved
            </th>
            <th scope="col" className="w-24 px-4 py-3 text-right font-medium">
              Available
            </th>
            <th scope="col" className="w-24 px-4 py-3 text-right font-medium">
              On order
            </th>
            <th scope="col" className="w-24 px-4 py-3 text-right font-medium">
              Minimum
            </th>
            <th scope="col" className="w-36 px-4 py-3 font-medium">
              <span className="sr-only">Below minimum</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => {
            const part = entry.item;
            const found = hint(entry);
            return (
              <tr
                key={part.part_no}
                onClick={(event) => {
                  if (!(event.target as HTMLElement).closest("a")) router.push(`/stock/${part.part_no}`);
                }}
                className="cursor-pointer border-t border-line transition-colors hover:bg-page"
              >
                <td className="px-4">
                  <Link
                    href={`/stock/${part.part_no}`}
                    className="flex min-h-14 items-center rounded font-medium text-navy hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
                  >
                    {sentenceCase(part.part_name)}
                  </Link>
                  {found ? <p className="mt-1 text-xs text-muted">{found}</p> : null}
                </td>
                <td className="px-4 py-3.5 text-muted">{part.part_no}</td>
                <td className={number}>{part.in_store}</td>
                <td className={number}>{part.reserved}</td>
                <td className={`${number} font-medium text-navy`}>{part.available}</td>
                <td className={number}>{part.on_order}</td>
                <td className={number}>{part.minimum_stock}</td>
                <td className="px-4 py-3.5">{isBelowMinimum(part) ? <BelowMinimumChip /> : null}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PartCard({ part, hint }: { part: PartRow; hint: string | null }) {
  return (
    <Link
      href={`/stock/${part.part_no}`}
      className="flex w-full items-center gap-3 rounded-2xl border border-line bg-card p-4 transition-colors hover:border-navy/40 hover:bg-page active:bg-page focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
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
      <dd className={`mt-0.5 text-lg font-medium tabular-nums ${strong ? "text-navy" : "text-ink"}`}>
        {value}
      </dd>
    </div>
  );
}
