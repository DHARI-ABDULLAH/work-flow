"use client";

import { useId } from "react";

/** A few filter choices side by side, each with its count. The selected one is navy. */
export function Segments<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  /** Read out by screen readers; not shown. */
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
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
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
                selected ? "border-navy bg-navy text-white" : "border-line bg-card text-ink hover:border-navy/40"
              }`}
            >
              <span className="text-[13px] leading-tight">{option.label}</span>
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
