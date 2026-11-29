"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Card, Notice, Skeleton } from "@/components/Card";
import { PriorityChip } from "@/components/Chips";
import type { AdviceResponse, Recommendation, SavedAdvice } from "@/lib/advisor/types";
import { formatDateTime } from "@/lib/format";
import { getSavedAdvice } from "@/lib/requests";
import type { RoleId } from "@/lib/roles";

type Shown = { recommendations: Recommendation[]; at: string; model: string | null; inputs: string[] | null };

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
    inputs: inputsOf(saved.answer.meta?.inputs),
  };
}

/** The inputs saved with an answer, if they are in the expected form. */
function inputsOf(value: unknown): string[] | null {
  return Array.isArray(value) && value.every((item) => typeof item === "string") && value.length > 0
    ? (value as string[])
    : null;
}

const modelName = (model: string) => MODEL_NAMES[model] ?? model;

/**
 * Advice from the AI. The saved answer is shown first; the button asks for a new
 * one. With a unit it advises about that unit only, otherwise about the whole
 * facility for the signed-in role.
 */
export function AdvicePanel({
  roleId,
  unit,
  initial,
  title,
  intro,
  topics,
  inputs,
  model,
}: {
  roleId: RoleId;
  unit: string | null;
  /** The saved answer. null = nothing saved yet. undefined = it could not be read on the server, so it is read here. */
  initial: SavedAdvice | null | undefined;
  title: string;
  intro: string;
  /** What the app sends, with the real numbers. null while they are still being worked out. */
  inputs: string[] | null;
  /** The model that will be asked (its API id). */
  model: string;
  /** What will be analysed. When given, a screen with no saved advice shows it as the main screen. */
  topics?: string[];
}) {
  const [shown, setShown] = useState<Shown | null>(() => fromSaved(initial ?? null));
  // Until the saved answer has been read, never say that nothing is saved.
  const [checking, setChecking] = useState(initial === undefined);
  const [checkFailed, setCheckFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const running = useRef(false);

  useEffect(() => {
    if (initial !== undefined) return;
    let current = true;
    void getSavedAdvice(roleId, unit).then((saved) => {
      if (!current) return;
      if (saved.ok) setShown((now) => now ?? fromSaved(saved.data));
      else setCheckFailed(true);
      setChecking(false);
    });
    return () => {
      current = false;
    };
  }, [initial, roleId, unit]);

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
      setShown({
        recommendations: data.advice.recommendations,
        at: data.savedAt,
        model: data.advice.meta?.model ?? null,
        inputs: inputsOf(data.advice.meta?.inputs),
      });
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

  const button = (
    <button
      type="button"
      onClick={run}
      disabled={busy || checking}
      className="mt-4 min-h-12 w-full rounded-xl lg:w-auto lg:min-w-56 bg-teal px-4 text-base font-medium text-white transition-opacity hover:opacity-90 active:opacity-90 disabled:opacity-50"
    >
      {busy ? "Analysing..." : shown ? "Refresh" : unit ? "Analyse" : "Get advice"}
    </button>
  );

  return (
    <>
      {topics && !shown ? (
        <Card>
          <div className="lg:grid lg:grid-cols-2 lg:gap-12">
            <div>
              <span
                aria-hidden="true"
                className="flex size-14 items-center justify-center rounded-2xl bg-page text-navy"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="size-7"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 4l1.8 4.7L18.5 10l-4.7 1.3L12 16l-1.8-4.7L5.5 10l4.7-1.3z" />
                  <path d="M18.5 15.5v4M16.5 17.5h4" />
                </svg>
              </span>
              <h2 className="mt-4 text-xl font-medium text-navy">{title}</h2>
              <p className="mt-1 text-base text-muted">{intro}</p>
              <p className="mt-5 text-sm font-medium text-ink">What will be analysed</p>
              <ul className="mt-2 flex flex-col gap-2">
                {topics.map((topic) => (
                  <li key={topic} className="flex items-start gap-3 text-base text-ink">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 20 20"
                      className="mt-1 size-4 shrink-0 text-muted"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M4.5 10.5l3.5 3.5 7.5-8" />
                    </svg>
                    <span>{topic}</span>
                  </li>
                ))}
              </ul>
              <SavedLine checking={checking} failed={checkFailed} shown={null} />
              {button}
            </div>
            <HowItWorks inputs={inputs} model={model} open />
          </div>
        </Card>
      ) : (
        <Card label={title}>
          <p className="mt-1 text-sm text-muted">{intro}</p>
          <SavedLine checking={checking} failed={checkFailed} shown={shown} />
          {button}
          <HowItWorks inputs={inputs} model={model} open={!shown && !checking} row />
        </Card>
      )}

      {error ? <Notice title={error} /> : null}
      {note ? <p className="text-sm text-muted">{note}</p> : null}

      {busy && !shown ? <AdviceSkeleton /> : null}
      {shown ? (
        <div
          className={`grid gap-3 transition-opacity md:gap-4 ${topics ? "lg:grid-cols-2" : ""} ${busy ? "opacity-50" : ""}`}
          aria-busy={busy}
        >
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

/** What is saved, and when: "Generated 28-Nov-2026 15:36 · Claude Opus 5.5", then the inputs that were used. */
function SavedLine({ checking, failed, shown }: { checking: boolean; failed: boolean; shown: Shown | null }) {
  if (checking) {
    return (
      <div role="status" aria-label="Checking for saved advice" className="mt-3">
        <Skeleton className="h-3 w-2/3" />
      </div>
    );
  }
  if (failed) return <p className="mt-3 text-sm text-muted">Saved advice could not be loaded.</p>;
  if (!shown) return <p className="mt-3 text-sm text-muted">No advice saved yet.</p>;
  return (
    <div className="mt-3 text-sm text-muted">
      <p>
        Generated {formatDateTime(shown.at)}
        {shown.model ? ` · ${modelName(shown.model)}` : ""}
      </p>
      {shown.inputs ? <p className="mt-0.5">Inputs used: {shown.inputs.join(", ")}.</p> : null}
    </div>
  );
}

/**
 * Three short steps that show where the advice comes from: the numbers the app
 * sends, what Claude does with them, and what the person does with the result.
 */
function HowItWorks({
  inputs,
  model,
  open,
  row = false,
}: {
  inputs: string[] | null;
  model: string;
  open: boolean;
  /** From 1024px: the three steps side by side instead of one under the other. */
  row?: boolean;
}) {
  const steps = [
    {
      name: "Input",
      body: inputs ? (
        <>The app calculates and sends {inputs.join(", ")}.</>
      ) : (
        <span role="status" aria-label="Counting the inputs" className="block pt-1">
          <Skeleton className="h-3 w-4/5" />
        </span>
      ),
    },
    {
      name: "AI",
      body: <>Claude reads these numbers and writes the recommendations. Model: {modelName(model)}.</>,
    },
    {
      name: "Result",
      body: (
        <>
          Each recommendation links to the requests it is based on. The person decides and acts from the
          request page.
        </>
      ),
    },
  ];
  const list = (className: string) => (
    <ol className={className}>
      {steps.map((step, index) => (
        <li key={step.name} className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex size-6 shrink-0 items-center justify-center rounded-full bg-page text-xs font-medium text-navy"
          >
            {index + 1}
          </span>
          <p className="min-w-0 text-sm text-muted">
            <span className="font-medium text-ink">{step.name}. </span>
            {step.body}
          </p>
        </li>
      ))}
    </ol>
  );

  return (
    <>
      {/* Phone and tablet: a block that opens and closes. */}
      <details open={open} className="group mt-4 rounded-xl border border-line lg:hidden">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-3 text-sm font-medium text-ink hover:bg-page [&::-webkit-details-marker]:hidden">
          How it works
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            className="size-4 shrink-0 text-muted transition-transform group-open:rotate-90"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M7.5 4.5 13 10l-5.5 5.5" />
          </svg>
        </summary>
        {list("flex flex-col gap-3 px-3 pt-1 pb-3")}
      </details>

      {/* Desktop: always visible. */}
      <div className={`hidden lg:block ${row ? "mt-5 border-t border-line pt-4" : "rounded-xl bg-page p-5"}`}>
        <p className="text-sm font-medium text-ink">How it works</p>
        {list(row ? "mt-3 grid grid-cols-3 gap-6" : "mt-3 flex flex-col gap-4")}
      </div>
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
        {showTitle ? <h3 className="min-w-0 text-sm font-medium text-muted">{r.title}</h3> : null}
        <PriorityChip priority={r.priority} />
      </div>
      <p className="mt-3 text-[17px] leading-snug font-semibold text-ink">{r.action}</p>
      {r.reason ? <p className="mt-2 text-sm text-muted">{r.reason}</p> : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {r.evidence.length > 0 ? (
          <>
            <span className="text-xs text-muted">Based on</span>
            {r.evidence.map((requestNo) => (
              <Link
                key={requestNo}
                href={`/requests/${requestNo}`}
                className="inline-flex min-h-11 items-center rounded-full border border-line px-3 text-sm text-navy transition-colors hover:bg-page active:bg-page"
              >
                {requestNo}
              </Link>
            ))}
          </>
        ) : null}
        <span className="ml-auto inline-flex shrink-0 items-center rounded-full bg-page px-2.5 py-0.5 text-xs whitespace-nowrap text-muted">
          {CONFIDENCE_LABEL[r.confidence]} confidence
        </span>
      </div>
    </article>
  );
}

export function AdviceSkeleton() {
  return (
    <div role="status" aria-label="Loading advice" className="grid gap-3 md:gap-4 lg:grid-cols-2">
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
