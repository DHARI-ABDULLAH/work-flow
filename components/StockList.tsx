"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { BelowMinimumChip } from "@/components/Chips";
import { sentenceCase } from "@/lib/format";
import { useLive } from "@/lib/live";
import { listParts } from "@/lib/requests";
import { isBelowMinimum } from "@/lib/stock";
import type { PartRow } from "@/lib/types";

const LIVE_TABLES = ["spare_parts"] as const;

type Filter = "all" | "below" | "ok";

/** The 22 spare parts. Opening one shows the requests that hold it or wait for it. */
export function StockList({ initial }: { initial: PartRow[] }) {
  // Starts with what the server loaded, then follows changes made on other phones.
  const [parts, setParts] = useState(initial);
  useLive("stock", LIVE_TABLES, async () => {
    const latest = await listParts();
    if (latest.ok) setParts(latest.data);
  });

  const [filter, setFilter] = useState<Filter>("all");

  // Below minimum: fewer in store than the minimum stock. OK: everything else.
  const counts = useMemo(() => {
    const below = parts.filter(isBelowMinimum).length;
    return { all: parts.length, below, ok: parts.length - below };
  }, [parts]);
  const visible = parts.filter(
    (part) => filter === "all" || (filter === "below") === isBelowMinimum(part),
  );

  return (
    <>
      <Segments
        label="Show"
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: "All", count: counts.all },
          { value: "below", label: "Below minimum", count: counts.below },
          { value: "ok", label: "OK", count: counts.ok },
        ]}
      />

      <p aria-live="polite" className="text-sm text-muted">
        {filter === "all" ? `${parts.length} parts` : `${visible.length} of ${parts.length} parts`}
      </p>

      {visible.length === 0 ? (
        <p className="rounded-2xl border border-line bg-card p-4 text-base text-muted">
          {filter === "below" ? "No part is below its minimum stock." : "No parts to show."}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {visible.map((part) => (
            <li key={part.part_no}>
              <PartCard part={part} />
            </li>
          ))}
        </ul>
      )}

      <p className="text-sm text-muted">Below minimum means fewer in store than the minimum stock.</p>
    </>
  );
}

/** A few choices side by side, each with its count. The selected one is navy. */
function Segments<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; count: number }[];
}) {
  const labelId = useId();
  return (
    <div role="radiogroup" aria-labelledby={labelId}>
      <p id={labelId} className="sr-only">
        {label}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.value)}
              className={`flex min-h-14 flex-col items-center justify-center rounded-xl border px-1 py-2 text-center transition-colors ${
                selected ? "border-navy bg-navy text-white" : "border-line bg-card text-ink"
              }`}
            >
              <span className="text-sm leading-tight">{option.label}</span>
              <span className={`mt-0.5 text-base font-medium tabular-nums ${selected ? "text-white" : "text-navy"}`}>
                {option.count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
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
