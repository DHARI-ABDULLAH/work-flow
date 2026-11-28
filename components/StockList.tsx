"use client";

import Link from "next/link";
import { useState } from "react";
import { BelowMinimumChip } from "@/components/Chips";
import { sentenceCase } from "@/lib/format";
import { useLive } from "@/lib/live";
import { listParts } from "@/lib/requests";
import { isBelowMinimum } from "@/lib/stock";
import type { PartRow } from "@/lib/types";

const LIVE_TABLES = ["spare_parts"] as const;

/** The 22 spare parts. Opening one shows the requests that hold it or wait for it. */
export function StockList({ initial }: { initial: PartRow[] }) {
  // Starts with what the server loaded, then follows changes made on other phones.
  const [parts, setParts] = useState(initial);
  useLive("stock", LIVE_TABLES, async () => {
    const latest = await listParts();
    if (latest.ok) setParts(latest.data);
  });

  const below = parts.filter(isBelowMinimum).length;

  return (
    <>
      <p aria-live="polite" className="text-sm text-muted">
        {parts.length} parts · {below} below minimum
      </p>

      <ul className="flex flex-col gap-3">
        {parts.map((part) => (
          <li key={part.part_no}>
            <PartCard part={part} />
          </li>
        ))}
      </ul>

      <p className="text-sm text-muted">Below minimum means fewer in store than the minimum stock.</p>
    </>
  );
}

function PartCard({ part }: { part: PartRow }) {
  return (
    <Link
      href={`/stock/${part.part_no}`}
      className="block rounded-2xl border border-line bg-card p-4 transition-colors active:bg-page"
    >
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
