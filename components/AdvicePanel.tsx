"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Card, Notice, Skeleton } from "@/components/Card";
import { PriorityChip } from "@/components/Chips";
import type { AdviceResponse, Recommendation, SavedAdvice } from "@/lib/advisor/types";
import { formatDateTime } from "@/lib/format";

type Shown = { recommendations: Recommendation[]; at: string; model: string | null };

const MODEL_NAMES: Record<string, string> = {
  "claude-opus-5-5": "Claude Opus 5.5",
  "claude-sonnet-5-5": "Claude Sonnet 5.5",
  "claude-fable-5-2": "Claude Fable 5.2",
  "claude-haiku-5-5": "Claude Haiku 5.5",
};

const CONFIDENCE_LABEL = { high: "High", medium: "Medium", low: "Low" } as const;

/** How long to wait for the route before giving up. The route itself stops at 60 seconds. */
const WAIT_MS = 58_000;

function fromSaved(saved: SavedAdvice | null): Shown | null {
  if (!saved) return null;
  return {
    recommendations: saved.answer.recommendations,
    at: saved.created_at,
    model: saved.answer.meta?.model ?? null,
  };
}

/**
 * Advice from the AI. The saved answer is shown first; the button asks for a new
 * one. With a unit it advises about that unit only, otherwise about the whole
 * facility for the signed-in role.
 */
export function AdvicePanel({
  unit,
  initial,
  title,
  intro,
}: {
  unit: string | null;
  initial: SavedAdvice | null;
  title: string;
  intro: string;
}) {
  const [shown, setShown] = useState<Shown | null>(() => fromSaved(initial));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const running = useRef(false);

  async function run() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    setNote(null);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), WAIT_MS);
    try {
      const response = await fetch("/api/advisor", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(unit ? { scope: "unit", unit } : { scope: "role" }),
        signal: controller.signal,
      });
      let data: AdviceResponse | null = null;
      try {
        data = (await response.json()) as AdviceResponse;
      } catch {
        data = null;
      }
      if (!data || !data.ok) {
        setError(data && !data.ok ? data.message : "The AI advice could not be created. Try again.");
        return;
      }
      setShown({ recommendations: data.advice.recommendations, at: data.savedAt, model: data.advice.meta?.model ?? null });
      setNote(data.note);
    } catch {
      setError(
        controller.signal.aborted
          ? "Claude took too long to answer. Try again."
          : "The connection failed. Check the network and try again.",
      );
    } finally {
      clearTimeout(timer);
      running.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <Card label={title}>
        <p className="mt-1 text-sm text-muted">{intro}</p>
        <p className="mt-3 text-sm text-muted">
          {shown
            ? `Saved ${formatDateTime(shown.at)}${shown.model ? ` · ${MODEL_NAMES[shown.model] ?? shown.model}` : ""}`
            : "No advice saved yet."}
        </p>
        <button
          type="button"
          onClick={run}
          disabled={busy}
          className="mt-3 min-h-12 w-full rounded-xl bg-teal px-4 text-base font-medium text-white transition-opacity active:opacity-90 disabled:opacity-50"
        >
          {busy ? "Analysing..." : shown ? "Refresh" : unit ? "Analyse" : "Get advice"}
        </button>
      </Card>

      {error ? <Notice title={error} /> : null}
      {note ? <p className="text-sm text-muted">{note}</p> : null}

      {busy && !shown ? <AdviceSkeleton /> : null}
      {shown ? (
        <div className={`flex flex-col gap-3 transition-opacity ${busy ? "opacity-50" : ""}`} aria-busy={busy}>
          {shown.recommendations.map((recommendation, index) => (
            <RecommendationCard key={`${index}-${recommendation.title}`} recommendation={recommendation} />
          ))}
        </div>
      ) : null}
      {busy ? (
        <p role="status" className="text-sm text-muted">
          Reading the request history. This can take up to a minute.
        </p>
      ) : null}

      {shown ? (
        <p className="text-sm text-muted">
          The numbers are calculated by the app. The AI explains and recommends; the person decides.
        </p>
      ) : null}
    </>
  );
}

const words = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2);

/** A title that is the action again, as a sentence, adds nothing: it is left out. */
function titleRepeatsAction(title: string, action: string): boolean {
  const titleWords = words(title);
  if (titleWords.length < 4) return false; // a short topic label is what a title should be
  const inAction = new Set(words(action));
  return titleWords.filter((word) => inAction.has(word)).length / titleWords.length >= 0.7;
}

function RecommendationCard({ recommendation: r }: { recommendation: Recommendation }) {
  const showTitle = !titleRepeatsAction(r.title, r.action);
  return (
    <article className="rounded-2xl border border-line bg-card p-4">
      <div className={`flex items-start gap-3 ${showTitle ? "justify-between" : "justify-start"}`}>
        {showTitle ? <h3 className="text-base font-medium text-navy">{r.title}</h3> : null}
        <PriorityChip priority={r.priority} />
      </div>
      <p className="mt-2 text-base font-medium text-ink">{r.action}</p>
      {r.reason ? <p className="mt-2 text-sm text-muted">{r.reason}</p> : null}

      {r.evidence.length > 0 ? (
        <div className="mt-3">
          <p className="text-xs text-muted">Based on</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {r.evidence.map((requestNo) => (
              <Link
                key={requestNo}
                href={`/requests/${requestNo}`}
                className="inline-flex min-h-11 items-center rounded-full border border-line px-3 text-sm text-navy transition-colors active:bg-page"
              >
                {requestNo}
              </Link>
            ))}
          </div>
        </div>
      ) : null}
      <p className="mt-2 text-xs text-muted">Confidence: {CONFIDENCE_LABEL[r.confidence]}</p>
    </article>
  );
}

export function AdviceSkeleton() {
  return (
    <div role="status" aria-label="Loading advice" className="flex flex-col gap-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="rounded-2xl border border-line bg-card p-4">
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-3/5" />
            <Skeleton className="h-5 w-14 rounded-full" />
          </div>
          <Skeleton className="mt-4 h-4 w-full" />
          <Skeleton className="mt-2 h-4 w-4/5" />
          <Skeleton className="mt-4 h-8 w-40 rounded-full" />
        </div>
      ))}
    </div>
  );
}
