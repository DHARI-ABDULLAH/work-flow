import type { Department, EventRow, RequestRow, Step } from "./types";

/**
 * The route of one request: a roadmap built from its events and its current step.
 * Raised, Accepted, Inspected, Spare part (only when the request has one), Repair
 * and Done, with who did each stage and when. Nothing here changes a request.
 */

export type RouteState = "done" | "current" | "future" | "cancelled";
export type StageKey = "raised" | "accepted" | "inspected" | "part" | "repair" | "done" | "cancelled";

export type SubStep = { label: string; done: boolean; who: string | null; at: string | null };

export type RouteStage = {
  key: StageKey;
  label: string;
  state: RouteState;
  /** The role that finished the stage. */
  who: string | null;
  /** When the stage was finished (ISO time). */
  at: string | null;
  /** The steps of the spare part stage. */
  sub: SubStep[];
  /** The reason, for a cancelled request. */
  note: string | null;
};

export type Route = {
  stages: RouteStage[];
  /** "Engineer", "Store Keeper", "Operator": who has the next step. Null when the request is closed. */
  nowWith: string | null;
};

const ROLE_OF: Record<Department, string> = {
  OPERATIONS: "Operator",
  MAINTENANCE: "Engineer",
  STORE: "Store Keeper",
};

const LABEL: Record<StageKey, string> = {
  raised: "Raised",
  accepted: "Accepted",
  inspected: "Inspected",
  part: "Spare part",
  repair: "Repair",
  done: "Done and confirmed",
  cancelled: "Cancelled",
};

/** The last stage that is finished, from the step the request has reached. */
function lastDoneKey(step: Step, hasPart: boolean): StageKey | null {
  switch (step) {
    case "new":
      return "raised";
    case "accepted":
      return "accepted";
    case "inspected":
    case "part_requested":
    case "not_in_stock":
    case "ordered":
    case "ready_at_store":
    case "sent":
      return "inspected";
    case "received_at_site":
      return hasPart ? "part" : "inspected";
    case "repairing":
      return hasPart ? "part" : "inspected";
    case "repair_complete":
      return "repair";
    case "done":
      return "done";
    default:
      return null;
  }
}

/** How far a spare part has gone: 1 requested, 2 at the Store, 3 sent, 4 at site. */
function partRank(step: Step): number {
  switch (step) {
    case "part_requested":
    case "not_in_stock":
    case "ordered":
      return 1;
    case "ready_at_store":
      return 2;
    case "sent":
      return 3;
    case "received_at_site":
    case "repairing":
    case "repair_complete":
    case "done":
      return 4;
    default:
      return 0;
  }
}

export function buildRoute(
  request: Pick<RequestRow, "step" | "status" | "action_by" | "spare_part">,
  events: EventRow[],
): Route {
  // Oldest first, so "first" means the first time it happened.
  const sorted = [...events].sort((a, b) => a.at.localeCompare(b.at) || a.id - b.id);
  const find = (...actions: string[]): EventRow | null =>
    sorted.find((event) => actions.includes(event.action)) ?? null;

  const partActions = [
    "part requested",
    "reserved",
    "not in stock",
    "ordered from supplier",
    "supplier delivery received",
    "sent",
    "part received at site",
  ];
  const hasPart = request.spare_part !== null || sorted.some((event) => partActions.includes(event.action));
  const cancelled = request.status === "Cancelled" || request.step === "cancelled";

  // The event that finishes each stage.
  const finishing: Record<Exclude<StageKey, "cancelled">, EventRow | null> = {
    raised: find("raised"),
    accepted: find("accepted"),
    inspected: find("inspected", "part requested"),
    part: find("part received at site"),
    repair: find("repair completed"),
    done: find("confirmed back in service"),
  };

  const keys: Exclude<StageKey, "cancelled">[] = [
    "raised",
    "accepted",
    "inspected",
    ...(hasPart ? (["part"] as const) : []),
    "repair",
    "done",
  ];

  // Which stages are finished.
  let doneCount: number;
  if (cancelled) {
    // Only the unbroken run of finished stages from the start counts.
    doneCount = keys.findIndex((key) => !finishing[key]);
    if (doneCount === -1) doneCount = keys.length;
  } else {
    const last = lastDoneKey(request.step, hasPart);
    const byStep = last ? keys.indexOf(last as Exclude<StageKey, "cancelled">) + 1 : 0;
    const byEvents = keys.findIndex((key) => !finishing[key]);
    doneCount = last ? byStep : byEvents === -1 ? keys.length : byEvents;
  }

  const rank = partRank(request.step);
  const reserved = find("reserved");
  const ordered = find("ordered from supplier", "not in stock");
  const delivered = find("supplier delivery received");
  const storeEvent = reserved ?? delivered;
  const sub: SubStep[] = [
    { label: "Requested", ...pick(find("part requested"), !cancelled && rank >= 1) },
    {
      label: reserved ? "Reserved" : ordered ? "Ordered" : "Reserved or ordered",
      ...pick(storeEvent, !cancelled && rank >= 2),
    },
    { label: "Sent", ...pick(find("sent"), !cancelled && rank >= 3) },
    { label: "Received at site", ...pick(find("part received at site"), !cancelled && rank >= 4) },
  ];

  const stages: RouteStage[] = keys.map((key, index) => {
    const event = finishing[key];
    const state: RouteState =
      index < doneCount ? "done" : index === doneCount && !cancelled ? "current" : "future";
    return {
      key,
      label: LABEL[key],
      state,
      who: state === "done" ? (event?.role ?? null) : null,
      at: state === "done" ? (event?.at ?? null) : null,
      sub: key === "part" ? sub : [],
      note: null,
    };
  });

  if (cancelled) {
    const event = find("cancelled");
    return {
      stages: [
        ...stages.slice(0, doneCount),
        {
          key: "cancelled",
          label: LABEL.cancelled,
          state: "cancelled",
          who: event?.role ?? null,
          at: event?.at ?? null,
          sub: [],
          note: event?.note ?? null,
        },
      ],
      nowWith: null,
    };
  }

  const open = request.status !== "Done";
  return { stages, nowWith: open && request.action_by ? ROLE_OF[request.action_by] : null };
}

function pick(
  event: EventRow | null,
  byStep: boolean,
): { done: boolean; who: string | null; at: string | null } {
  return { done: Boolean(event) || byStep, who: event?.role ?? null, at: event?.at ?? null };
}

/** "35 min", "12 h", "2 d 3 h": the time between two moments. */
export function spanText(from: string, to: string): string | null {
  const ms = Date.parse(to) - Date.parse(from);
  if (!Number.isFinite(ms) || ms < 0) return null;
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return "under 1 min";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h`;
  const days = Math.floor(hours / 24);
  const rest = hours - days * 24;
  return rest > 0 ? `${days} d ${rest} h` : `${days} d`;
}
