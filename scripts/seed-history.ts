/**
 * The history of the demo requests.
 *
 * Every request in the seed already has its current step (status, part status,
 * remarks). This builds the earlier events that lead to it, with the same action
 * names, roles and notes that perform_action() writes, so the request page shows
 * a believable history from Raised up to where the request is now.
 *
 * Nothing here changes a request. The times are worked out from the request
 * number, so the same seed always gives the same history.
 */

export type SeedRequest = {
  no: string;
  requestDate: string; // yyyy-mm-dd
  lastUpdate: string; // yyyy-mm-dd
  status: string;
  hasPart: boolean;
  partStatus: string | null;
  /** Hours the job waited because the part was not in stock. */
  waitHours: number | null;
  remarks: string | null;
};

export type HistoryEvent = {
  requestNo: string;
  /** A timestamp with the Kuwait offset, for example "2026-11-24 09:12:00+03". */
  at: string;
  role: "Operator" | "Engineer" | "Store Keeper";
  action: string;
  note: string;
};

type Step = { action: string; role: HistoryEvent["role"]; note: string };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const ACCEPTED: Step = { action: "accepted", role: "Engineer", note: "RECEIVED BY MAINTENANCE - INSPECTION PENDING" };
const INSPECTED: Step = { action: "inspected", role: "Engineer", note: "INSPECTED - JOB SCHEDULED WITH MAINTENANCE" };
const PART_REQUESTED: Step = { action: "part requested", role: "Engineer", note: "PART REQUESTED - STORE CHECKING STOCK" };
const RESERVED: Step = { action: "reserved", role: "Store Keeper", note: "PART READY AT STORE - WAITING DELIVERY" };
const NOT_IN_STOCK: Step = { action: "not in stock", role: "Store Keeper", note: "PART NOT IN STOCK - STORE TO ORDER" };
const ORDERED: Step = { action: "ordered from supplier", role: "Store Keeper", note: "" }; // the expected date is filled in later
const DELIVERED: Step = { action: "supplier delivery received", role: "Store Keeper", note: "PART READY AT STORE - WAITING DELIVERY" };
const SENT: Step = { action: "sent", role: "Store Keeper", note: "PART ON THE WAY TO SITE" };
const RECEIVED: Step = { action: "part received at site", role: "Engineer", note: "PART RECEIVED AT SITE - READY TO START" };
const STARTED: Step = { action: "repair started", role: "Engineer", note: "REPAIR IN PROGRESS" };
const COMPLETED: Step = { action: "repair completed", role: "Engineer", note: "REPAIR COMPLETED - WAITING OPERATION CONFIRMATION" };
const CONFIRMED: Step = { action: "confirmed back in service", role: "Operator", note: "WORK COMPLETED AND SYSTEM NORMAL" };

/** The steps a request has been through to reach its current step. Null when the combination is not known. */
function pathFor(request: SeedRequest): Step[] | null {
  const waited = (request.waitHours ?? 0) > 0;
  // The part gets to the Store: reserved from stock, or not in stock, ordered and delivered.
  const atStore = waited ? [NOT_IN_STOCK, ORDERED, DELIVERED] : [RESERVED];
  const partToSite = [ACCEPTED, PART_REQUESTED, ...atStore, SENT, RECEIVED];
  const noPart = [ACCEPTED, INSPECTED];
  const prepared = request.hasPart ? partToSite : noPart;

  switch (request.status) {
    case "Cancelled": {
      const reason = /DUPLICATE/i.test(request.remarks ?? "") ? "Duplicate request" : "Cancelled by Operations";
      return [{ action: "cancelled", role: "Operator", note: reason }];
    }
    case "Pending":
      if (request.remarks === "NEW REQUEST - WAITING MAINTENANCE") return [];
      if (request.remarks === "RECEIVED BY MAINTENANCE - INSPECTION PENDING") return [ACCEPTED];
      if (request.remarks === "INSPECTED - JOB SCHEDULED WITH MAINTENANCE") return [ACCEPTED, INSPECTED];
      return null;
    case "Waiting Spare Part":
      if (!request.hasPart) return null;
      switch (request.partStatus) {
        case "STORE CHECKING":
          return [ACCEPTED, PART_REQUESTED];
        case "NOT IN STOCK":
          return [ACCEPTED, PART_REQUESTED, NOT_IN_STOCK];
        case "ORDERED FROM SUPPLIER":
          return [ACCEPTED, PART_REQUESTED, NOT_IN_STOCK, { ...ORDERED, note: request.remarks ?? "" }];
        case "READY AT STORE":
          return [ACCEPTED, PART_REQUESTED, ...atStore];
        case "ON THE WAY":
          return [ACCEPTED, PART_REQUESTED, ...atStore, SENT];
        default:
          return null;
      }
    case "In Progress":
      if (request.remarks === "PART RECEIVED AT SITE - READY TO START") return request.hasPart ? partToSite : null;
      if (request.remarks === "REPAIR IN PROGRESS") return [...prepared, STARTED];
      if (request.remarks === "REPAIR COMPLETED - WAITING OPERATION CONFIRMATION") return [...prepared, STARTED, COMPLETED];
      return null;
    case "Done":
      return [...prepared, STARTED, COMPLETED, CONFIRMED];
    default:
      return null;
  }
}

function hash(text: string): number {
  let h = 2166136261;
  for (const ch of text) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * The times below were first worked out from the earlier form of the number (letter R, a dash,
 * three digits). The numbers are now "SR-0096"; this keeps the same key, so the history of every request keeps its times.
 */
function legacyKey(requestNo: string): string {
  return `R-${String(Number(requestNo.replace(/\D/g, ""))).padStart(3, "0")}`;
}

function plusDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

const two = (n: number) => String(n).padStart(2, "0");

/**
 * Spreads `count` events over the days from the request date to the last update,
 * in working hours (08:30 to about 16:30 Kuwait time). The last event falls on the
 * last update date, and every event is after the "raised" event of that request.
 */
function schedule(requestNo: string, from: string, to: string, count: number): { date: string; minutes: number }[] {
  const lastDay = Math.max(0, daysBetween(from, to));
  const dayOf = Array.from({ length: count }, (_, i) => Math.min(lastDay, Math.floor(((i + 1) * (lastDay + 1)) / count)));

  const slots: { date: string; minutes: number }[] = [];
  const onDay = new Map<number, number>();
  for (const day of dayOf) onDay.set(day, (onDay.get(day) ?? 0) + 1);
  const seen = new Map<number, number>();
  dayOf.forEach((day, index) => {
    const size = onDay.get(day)!;
    const position = seen.get(day) ?? 0;
    seen.set(day, position + 1);
    const spacing = Math.floor(420 / size);
    const jitter = hash(`${legacyKey(requestNo)}:${index}`) % Math.max(1, Math.min(30, spacing - 5));
    slots.push({ date: plusDays(from, day), minutes: 8 * 60 + 30 + position * spacing + jitter });
  });
  return slots;
}

export function buildHistory(requests: SeedRequest[]): HistoryEvent[] {
  const events: HistoryEvent[] = [];
  const unknown: string[] = [];

  for (const request of requests) {
    const path = pathFor(request);
    if (path === null) {
      unknown.push(`${request.no}: ${request.status} / ${request.partStatus ?? "no part status"} / ${request.remarks}`);
      continue;
    }
    if (path.length === 0) continue;

    const slots = schedule(request.no, request.requestDate, request.lastUpdate, path.length);
    path.forEach((step, index) => {
      const slot = slots[index];
      let note = step.note;
      if (step === ORDERED && note === "") {
        // Expected on the day the delivery was received.
        const delivered = slots[path.findIndex((item) => item === DELIVERED)];
        const [, month, day] = (delivered ?? slot).date.split("-").map(Number);
        note = `PART ORDERED FROM SUPPLIER - EXPECTED ${two(day)}-${MONTHS[month - 1]}`;
      }
      events.push({
        requestNo: request.no,
        at: `${slot.date} ${two(Math.floor(slot.minutes / 60))}:${two(slot.minutes % 60)}:00+03`,
        role: step.role,
        action: step.action,
        note,
      });
    });
  }

  if (unknown.length) {
    throw new Error(`The history does not know these requests:\n  ${unknown.join("\n  ")}`);
  }
  return events;
}
