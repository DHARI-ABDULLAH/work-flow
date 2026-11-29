import { Card } from "@/components/Card";
import { formatDateTime } from "@/lib/format";
import { spanText, type Route, type RouteStage, type RouteState } from "@/lib/route";

const STATE_TEXT: Record<RouteState, string> = {
  done: "Finished",
  current: "Current stage",
  future: "Not reached yet",
  cancelled: "Cancelled",
};

/**
 * The roadmap of a request: a stepper from Raised to Done. A finished stage shows
 * who did it and when, the current one says who has it now, later ones are muted,
 * and the time between finished stages is written on the road. Horizontal from
 * 768px wide, vertical on a phone.
 */
export function RequestRoute({ route }: { route: Route }) {
  const { stages, nowWith } = route;
  const between = stages.map((stage, index) => {
    const previous = stages[index - 1];
    return previous?.at && stage.at && stage.state !== "future" ? spanText(previous.at, stage.at) : null;
  });

  return (
    <Card label="Request route">
      <p className="mt-1 text-sm text-muted">Where this request has been, and where it is now.</p>

      {/* Tablet and desktop: one row. */}
      <ol
        className="mt-6 hidden md:grid"
        style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))` }}
      >
        {stages.map((stage, index) => {
          const first = index === 0;
          const last = index === stages.length - 1;
          return (
            <li key={stage.key} className="relative flex flex-col items-center px-2 text-center">
              <div className="relative flex h-8 w-full items-center justify-center">
                {!first ? <Bar active={stages[index - 1].state === "done"} side="left" /> : null}
                {!last ? <Bar active={stage.state === "done"} side="right" /> : null}
                <Marker state={stage.state} />
              </div>
              {between[index] ? (
                <span className="absolute top-0 left-0 z-10 flex h-8 -translate-x-1/2 items-center bg-card px-1.5 text-xs text-muted">
                  {between[index]}
                </span>
              ) : null}
              <StageText stage={stage} nowWith={nowWith} center />
            </li>
          );
        })}
      </ol>

      {/* Phone: one column. */}
      <ol className="mt-5 flex flex-col md:hidden">
        {stages.map((stage, index) => {
          const last = index === stages.length - 1;
          return (
            <li key={stage.key} className="flex gap-3">
              <div className="flex flex-col items-center">
                <Marker state={stage.state} />
                {!last ? (
                  <span
                    aria-hidden="true"
                    className={`my-1 w-0.5 flex-1 rounded-full ${stage.state === "done" ? "bg-navy" : "bg-line"}`}
                  />
                ) : null}
              </div>
              <div className={`min-w-0 flex-1 ${last ? "" : "pb-5"}`}>
                <StageText
                  stage={stage}
                  nowWith={nowWith}
                  after={between[index]}
                  previous={stages[index - 1]?.label}
                />
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

/** Half of the road between two markers. */
function Bar({ active, side }: { active: boolean; side: "left" | "right" }) {
  return (
    <span
      aria-hidden="true"
      className={`absolute top-1/2 h-0.5 -translate-y-1/2 ${side === "left" ? "left-0 right-1/2" : "right-0 left-1/2"} ${
        active ? "bg-navy" : "bg-line"
      }`}
    />
  );
}

function Marker({ state }: { state: RouteState }) {
  const base = "relative z-[1] flex size-8 shrink-0 items-center justify-center rounded-full";
  if (state === "done") {
    return (
      <span aria-hidden="true" className={`${base} bg-navy text-white`}>
        <svg
          viewBox="0 0 20 20"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4.5 10.5l3.5 3.5 7.5-8" />
        </svg>
      </span>
    );
  }
  if (state === "current") {
    return (
      <span aria-hidden="true" className={`${base} border-2 border-navy bg-card`}>
        <span className="size-2.5 rounded-full bg-navy" />
      </span>
    );
  }
  if (state === "cancelled") {
    return (
      <span aria-hidden="true" className={`${base} bg-cancelled-bg text-cancelled-fg`}>
        <svg
          viewBox="0 0 20 20"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        >
          <path d="M5.5 5.5l9 9M14.5 5.5l-9 9" />
        </svg>
      </span>
    );
  }
  return <span aria-hidden="true" className={`${base} border-2 border-line bg-card`} />;
}

function StageText({
  stage,
  nowWith,
  center = false,
  after,
  previous,
}: {
  stage: RouteStage;
  nowWith: string | null;
  center?: boolean;
  /** The time since the stage before, shown in the vertical route. */
  after?: string | null;
  previous?: string;
}) {
  const muted = stage.state === "future";
  return (
    <div className={`mt-2 md:mt-3 ${center ? "flex flex-col items-center" : ""}`}>
      <p
        className={`text-base font-medium ${muted ? "text-muted" : stage.state === "cancelled" ? "text-cancelled-fg" : "text-navy"}`}
      >
        {stage.label}
        <span className="sr-only"> ({STATE_TEXT[stage.state]})</span>
      </p>

      {stage.state === "done" || stage.state === "cancelled" ? (
        <p className="text-xs text-muted">
          {stage.who ?? "Recorded"}
          {stage.at ? <span className="block">{formatDateTime(stage.at)}</span> : null}
        </p>
      ) : null}

      {after && previous ? (
        <p className="mt-0.5 text-xs text-muted md:hidden">
          {after} after {previous.toLowerCase()}
        </p>
      ) : null}

      {stage.state === "current" && nowWith ? (
        <p className="mt-1.5 inline-flex rounded-lg bg-navy/10 px-2.5 py-1 text-center text-xs leading-snug font-medium text-navy">
          Now: with {nowWith}
        </p>
      ) : null}

      {stage.note ? <p className="mt-1 text-xs break-words text-muted">{stage.note}</p> : null}

      {stage.sub.length > 0 && stage.state !== "future" ? (
        <ul className={`mt-2 flex flex-col gap-0.5 ${center ? "items-center" : ""}`}>
          {stage.sub.map((step) => (
            <li
              key={step.label}
              className={`flex items-center gap-1.5 text-xs ${step.done ? "text-ink" : "text-muted"}`}
            >
              <span
                aria-hidden="true"
                className={`size-1.5 shrink-0 rounded-full ${step.done ? "bg-navy" : "border border-line bg-card"}`}
              />
              <span>
                {step.label}
                {step.done && step.at && !center ? ` · ${formatDateTime(step.at)}` : ""}
                <span className="sr-only">{step.done ? " (done)" : " (not yet)"}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
