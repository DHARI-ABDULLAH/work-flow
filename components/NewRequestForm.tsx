"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import { raiseRequest } from "@/app/(app)/new/actions";
import { Card } from "@/components/Card";
import { sentenceCase } from "@/lib/format";
import type { EquipmentRow } from "@/lib/types";

type WorkType = "CORRECTIVE" | "PREVENTIVE" | "INSPECTION";
type Stopped = "YES" | "NO";

const WORK_TYPES: { value: WorkType; label: string }[] = [
  { value: "CORRECTIVE", label: "Corrective" },
  { value: "PREVENTIVE", label: "Preventive" },
  { value: "INSPECTION", label: "Inspection" },
];

const STOPPED: { value: Stopped; label: string }[] = [
  { value: "YES", label: "Yes" },
  { value: "NO", label: "No" },
];

const FIELD =
  "min-h-12 w-full rounded-xl border border-line bg-card px-3 text-base text-ink transition-colors placeholder:text-muted/70 hover:border-navy/40 focus:border-navy focus:outline-none";

const MAX_RESULTS = 6;
const MAX_LENGTH = 120;

/** "Level control valve · Desalter D-110", or just the equipment name for a main unit. */
function describe(tag: EquipmentRow): string {
  if (tag.tag_no === tag.unit) return sentenceCase(tag.description);
  return `${sentenceCase(tag.description)} · ${sentenceCase(tag.equipment)} ${tag.unit}`;
}

function search(equipment: EquipmentRow[], query: string): EquipmentRow[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const rank = (tag: EquipmentRow) => {
    const no = tag.tag_no.toLowerCase();
    if (no === q) return 0;
    if (no.startsWith(q)) return 1;
    if (no.includes(q)) return 2;
    if (`${tag.description} ${tag.main_equipment}`.toLowerCase().includes(q)) return 3;
    return -1;
  };
  return equipment
    .map((tag) => ({ tag, score: rank(tag) }))
    .filter((item) => item.score >= 0)
    .sort((a, b) => a.score - b.score || a.tag.tag_no.localeCompare(b.tag.tag_no, "en", { numeric: true }))
    .slice(0, MAX_RESULTS)
    .map((item) => item.tag);
}

export function NewRequestForm({ equipment }: { equipment: EquipmentRow[] }) {
  const router = useRouter();
  const searchId = useId();
  const seenId = useId();

  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<EquipmentRow | null>(null);
  const [description, setDescription] = useState("");
  const [workType, setWorkType] = useState<WorkType>("CORRECTIVE");
  const [stopped, setStopped] = useState<Stopped | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const results = useMemo(() => search(equipment, query), [equipment, query]);
  const ready = tag !== null && description.trim() !== "" && stopped !== null;

  function submit() {
    if (!tag || !stopped || pending) return;
    setError(null);
    startTransition(async () => {
      const result = await raiseRequest({ tagNo: tag.tag_no, description, workType, stopped });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      // Start clean for the next request, then open the one just raised.
      setQuery("");
      setTag(null);
      setDescription("");
      setWorkType("CORRECTIVE");
      setStopped(null);
      router.push(`/requests/${result.requestNo}?raised=1`);
    });
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) submit();
      }}
    >
      <Card>
        <label htmlFor={searchId} className="text-sm text-muted">
          Equipment tag
        </label>
        {tag ? (
          <div className="mt-2 flex items-center justify-between gap-3">
            <div>
              <p className="text-lg font-medium text-navy">{tag.tag_no}</p>
              <p className="text-sm text-muted">{describe(tag)}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setTag(null);
                setQuery("");
              }}
              className="flex min-h-11 items-center px-2 text-sm text-muted underline underline-offset-4 transition-colors hover:text-navy active:text-navy"
            >
              Change
            </button>
          </div>
        ) : (
          <>
            <input
              id={searchId}
              type="search"
              inputMode="search"
              autoComplete="off"
              autoCapitalize="characters"
              placeholder="Search tag number or equipment"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className={`mt-2 ${FIELD}`}
            />
            {query.trim() ? (
              results.length > 0 ? (
                <ul className="mt-2 divide-y divide-line">
                  {results.map((item) => (
                    <li key={item.tag_no}>
                      <button
                        type="button"
                        onClick={() => setTag(item)}
                        className="flex min-h-14 w-full flex-col justify-center py-2 text-left transition-colors hover:bg-page active:bg-page"
                      >
                        <span className="text-base font-medium text-navy">{item.tag_no}</span>
                        <span className="text-sm text-muted">{describe(item)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-muted">No tag matches. Check the tag number.</p>
              )
            ) : null}
          </>
        )}
      </Card>

      <Card>
        <label htmlFor={seenId} className="text-sm text-muted">
          What was seen
        </label>
        <textarea
          id={seenId}
          rows={2}
          maxLength={MAX_LENGTH}
          placeholder="For example: pump mechanical seal leak"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          className={`mt-2 resize-none py-3 ${FIELD}`}
        />
      </Card>

      <Card>
        <Choice label="Work type" options={WORK_TYPES} value={workType} onChange={setWorkType} />
      </Card>

      <Card>
        <Choice label="Equipment stopped" options={STOPPED} value={stopped} onChange={setStopped} />
        {stopped === "YES" && tag ? (
          <p className="mt-3 text-sm text-muted">
            {tag.unit} will be set to out of service until you confirm it is back in service.
          </p>
        ) : null}
      </Card>

      {error ? (
        <p role="alert" className="text-sm text-cancelled-fg">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={!ready || pending}
        className="min-h-12 w-full rounded-xl bg-teal px-4 text-base font-medium text-white transition-opacity hover:opacity-90 active:opacity-90 disabled:opacity-50"
      >
        {pending ? "Saving..." : "Raise request"}
      </button>
    </form>
  );
}

/** A small set of choices shown side by side. The selected one is navy. */
function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  const labelId = useId();
  return (
    <div role="radiogroup" aria-labelledby={labelId}>
      <p id={labelId} className="text-sm text-muted">
        {label}
      </p>
      <div className="mt-2 flex gap-2">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.value)}
              className={`min-h-12 flex-1 rounded-xl border px-2 text-base transition-colors ${
                selected ? "border-navy bg-navy font-medium text-white" : "border-line bg-card text-ink"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
