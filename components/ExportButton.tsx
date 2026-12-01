"use client";

import { useEffect, useRef, useState } from "react";

type State =
  | { name: "idle" }
  | { name: "busy" }
  | { name: "done"; rows: number }
  | { name: "error"; message: string };

/** How long "Exported 50 requests" stays on the button. */
const CONFIRMATION_MS = 4000;

/** The file name the server chose, from its Content-Disposition header. */
function fileName(response: Response, fallback: string): string {
  const match = /filename="?([^";]+)"?/.exec(response.headers.get("Content-Disposition") ?? "");
  return match ? match[1] : fallback;
}

/**
 * "Export to Excel": sends the numbers on screen (in the order shown) to /api/export and
 * saves the .xlsx file it returns. The button says how many rows were exported. Secondary
 * style: the one teal button of a page is its action.
 */
export function ExportButton({
  kind,
  ids,
  filters,
  singular,
  plural,
}: {
  kind: "requests" | "parts";
  /** What is on screen now: request numbers or part codes. */
  ids: string[];
  /** The filters the person chose, in words: written under the title of the file. */
  filters: string;
  singular: string;
  plural: string;
}) {
  const [state, setState] = useState<State>({ name: "idle" });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  async function download() {
    if (timer.current) clearTimeout(timer.current);
    setState({ name: "busy" });
    try {
      const response = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, ids, filters }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        setState({ name: "error", message: body?.message ?? "The file could not be made." });
        return;
      }
      const blob = await response.blob();
      const link = document.createElement("a");
      const url = URL.createObjectURL(blob);
      link.href = url;
      link.download = fileName(response, `WorkFlow_${kind}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);

      const rows = Number(response.headers.get("X-Row-Count")) || ids.length;
      setState({ name: "done", rows });
      timer.current = setTimeout(() => setState({ name: "idle" }), CONFIRMATION_MS);
    } catch {
      setState({ name: "error", message: "The file could not be made. Check the connection and try again." });
    }
  }

  const label =
    state.name === "busy"
      ? "Exporting…"
      : state.name === "done"
        ? `Exported ${state.rows} ${state.rows === 1 ? singular : plural}`
        : state.name === "error"
          ? "Export failed. Try again"
          : "Export to Excel";

  return (
    <>
      <button
        type="button"
        onClick={download}
        disabled={ids.length === 0 || state.name === "busy"}
        title={state.name === "error" ? state.message : undefined}
        className={`inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border bg-card px-4 text-base font-medium whitespace-nowrap transition-colors hover:bg-page active:bg-page disabled:opacity-50 disabled:hover:bg-card md:w-auto md:min-w-52 md:text-sm ${
          state.name === "error" ? "border-cancelled-fg text-cancelled-fg" : "border-navy text-navy"
        }`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          className="size-4 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {state.name === "done" ? <path d="M4.5 10.5l3.5 3.5 7.5-8" /> : <path d="M10 3v9M6.5 8.5 10 12l3.5-3.5M4 16h12" />}
        </svg>
        {label}
      </button>
      {/* Read out by screen readers: the full reason when it failed. */}
      <span role="status" className="sr-only">
        {state.name === "error" ? state.message : state.name === "done" ? label : ""}
      </span>
    </>
  );
}
