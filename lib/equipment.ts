import { requestNumber, sentenceCase } from "./format";
import { daysBetween } from "./service";
import { isExactRequestNumber, matchesAnyTerm } from "./search";
import type { EquipmentRow, Priority } from "./types";
import type { WorkItem } from "./work";

/**
 * Standby cover of an equipment (the Summary sheet's rule):
 *  - FULL: no unit is out of service.
 *  - SPARE_DOWN: a unit is out of service but two or more units are left.
 *  - NONE: a unit is out of service and one or none is left: no standby.
 */
export type Cover = "FULL" | "SPARE_DOWN" | "NONE";
export type CoverFilter = "all" | Cover;

export const COVER_LABEL: Record<Cover, string> = {
  FULL: "Full cover",
  SPARE_DOWN: "Spare unit down",
  NONE: "No standby",
};

/** The most urgent first. */
const COVER_RANK: Record<Cover, number> = { NONE: 0, SPARE_DOWN: 1, FULL: 2 };

/** A main unit with its accessories (valves, gauges, transmitters). */
export type UnitInfo = EquipmentRow & { accessories: EquipmentRow[] };

export type EquipmentGroup = {
  name: string;
  /** The three main units. */
  units: UnitInfo[];
  cover: Cover;
  /** RUNNING or STANDBY. */
  unitsLeft: number;
  /** Units that are out of service. */
  down: UnitInfo[];
  /** The priority that results from the units left. None when every unit is available. */
  priority: Priority | null;
};

/** A request on a unit, with what the unit page needs to show its history. */
export type HistoryItem = WorkItem & {
  request_date: string;
  work_type: "CORRECTIVE" | "PREVENTIVE" | "INSPECTION";
};

const isAvailable = (unit: Pick<EquipmentRow, "running_status">) =>
  unit.running_status === "RUNNING" || unit.running_status === "STANDBY";

export function coverOf(units: Pick<EquipmentRow, "running_status">[]): Cover {
  const down = units.filter((unit) => unit.running_status === "OUT OF SERVICE").length;
  if (down === 0) return "FULL";
  return units.filter(isAvailable).length >= 2 ? "SPARE_DOWN" : "NONE";
}

/**
 * Priority from the units left (CLAUDE.md, section 6): a stopped unit with no
 * standby left is CRITICAL, a stopped unit with the spare still there is HIGH.
 */
export function priorityOf(cover: Cover): Priority | null {
  if (cover === "NONE") return "CRITICAL";
  if (cover === "SPARE_DOWN") return "HIGH";
  return null;
}

const byTag = (a: Pick<EquipmentRow, "tag_no">, b: Pick<EquipmentRow, "tag_no">) =>
  a.tag_no.localeCompare(b.tag_no, "en", { numeric: true });

/** The ten equipment with their units, the least covered first. */
export function groupEquipment(rows: EquipmentRow[]): EquipmentGroup[] {
  const accessories = new Map<string, EquipmentRow[]>();
  for (const row of rows) {
    if (row.running_status !== null) continue;
    accessories.set(row.unit, [...(accessories.get(row.unit) ?? []), row]);
  }

  const units = new Map<string, UnitInfo[]>();
  for (const row of rows) {
    if (row.running_status === null) continue;
    const info: UnitInfo = { ...row, accessories: (accessories.get(row.tag_no) ?? []).sort(byTag) };
    units.set(row.equipment, [...(units.get(row.equipment) ?? []), info]);
  }

  return [...units.entries()]
    .map(([name, list]): EquipmentGroup => {
      const sorted = [...list].sort(byTag);
      const cover = coverOf(sorted);
      return {
        name,
        units: sorted,
        cover,
        unitsLeft: sorted.filter(isAvailable).length,
        down: sorted.filter((unit) => unit.running_status === "OUT OF SERVICE"),
        priority: priorityOf(cover),
      };
    })
    .sort((a, b) => COVER_RANK[a.cover] - COVER_RANK[b.cover] || a.name.localeCompare(b.name));
}

/** "P-204", "K-301 and K-303". */
function tagList(units: Pick<EquipmentRow, "tag_no">[]): string {
  const tags = units.map((unit) => unit.tag_no);
  return tags.length <= 1 ? (tags[0] ?? "") : `${tags.slice(0, -1).join(", ")} and ${tags[tags.length - 1]}`;
}

/** One plain sentence on the cover and what to do first, in the words of CLAUDE.md. */
export function coverSentence(group: EquipmentGroup): string {
  const tags = tagList(group.down);
  const many = group.down.length > 1;
  switch (group.cover) {
    case "NONE":
      return `No standby left. ${tags} ${many ? "are" : "is"} out of service. Fix first.`;
    case "SPARE_DOWN":
      return `${tags} ${many ? "are" : "is"} out of service. Fix ${many ? "them" : "it"} to get the spare back before the next fault.`;
    default:
      return "All three units are available.";
  }
}

/** "P-204 is out of service." Only the unit's own state. */
function unitState(unit: Pick<EquipmentRow, "tag_no" | "running_status">): string {
  switch (unit.running_status) {
    case "RUNNING":
      return `${unit.tag_no} is running.`;
    case "STANDBY":
      return `${unit.tag_no} is on standby.`;
    case "OUT OF SERVICE":
      return `${unit.tag_no} is out of service.`;
    default:
      return "";
  }
}

/**
 * The message at the top of a unit page: this unit's own state first, then what
 * is left of the standby cover. For P-202: "P-202 is running. P-204 is out of
 * service, so only one standby is left." On the stopped unit itself the two
 * parts are one sentence: "P-204 is out of service, so only one standby is left."
 * "No standby left" is said only when no unit of the equipment is on standby.
 */
export function unitSentence(
  group: EquipmentGroup,
  unit: Pick<EquipmentRow, "tag_no" | "running_status">,
): string {
  if (group.down.length === 0) return `${unitState(unit)} All three units are available.`.trim();

  const standby = group.units.filter((candidate) => candidate.running_status === "STANDBY").length;
  const many = group.down.length > 1;
  const left =
    standby === 0
      ? "there is no standby left"
      : standby === 1
        ? "only one standby is left"
        : `only ${standby === 2 ? "two" : standby} standbys are left`;
  const equipment = `${tagList(group.down)} ${many ? "are" : "is"} out of service, so ${left}.`;

  // A stopped unit is already named in the sentence about the equipment.
  return unit.running_status === "OUT OF SERVICE" ? equipment : `${unitState(unit)} ${equipment}`.trim();
}

/** What a request needs to be counted as a repeat. */
export type RepeatInput = Pick<
  HistoryItem,
  "request_no" | "request_date" | "work_description" | "tag_no" | "work_type" | "status" | "done_date"
>;

export type RepeatFault = {
  tag: string;
  description: string;
  /** The requests that count, oldest first. */
  requests: { request_no: string; date: string }[];
  /** Days between one request and the next. */
  gaps: number[];
  average: number;
  /** Raised while the earlier request for the same job was still open. Not counted. */
  duplicates: { request_no: string; date: string; of: string }[];
};

type JobGroup<T> = {
  /** Each one raised after the one before it was Done. The first is not a repeat of anything. */
  chain: T[];
  duplicates: { request: T; of: string }[];
};

/**
 * Groups corrective requests by tag and job, oldest first, and tells a repeat
 * from a duplicate. A request is a repeat only when the earlier request for the
 * same job on the same tag was already Done on the day the new one was raised
 * (or before). If the earlier one was still open, the new one is a duplicate
 * of it. Cancelled requests are left out, and so is planned work (service,
 * inspection), which repeats on purpose.
 */
function groupJobs<T extends RepeatInput>(history: T[]): JobGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const request of history) {
    if (request.work_type !== "CORRECTIVE" || request.status === "Cancelled") continue;
    const key = `${request.tag_no}\u0000${request.work_description}`;
    groups.set(key, [...(groups.get(key) ?? []), request]);
  }

  return [...groups.values()].map((list) => {
    const sorted = [...list].sort(
      (a, b) =>
        a.request_date.localeCompare(b.request_date) ||
        requestNumber(a.request_no) - requestNumber(b.request_no),
    );
    const chain: T[] = [sorted[0]];
    const duplicates: JobGroup<T>["duplicates"] = [];
    for (const request of sorted.slice(1)) {
      const earlier = chain[chain.length - 1];
      const closed =
        earlier.status === "Done" && earlier.done_date !== null && earlier.done_date <= request.request_date;
      if (closed) chain.push(request);
      else duplicates.push({ request, of: earlier.request_no });
    }
    return { chain, duplicates };
  });
}

/** The same fault on the same tag again, after the earlier one was Done. Duplicates are listed apart. */
export function repeatFaults<T extends RepeatInput>(history: T[]): RepeatFault[] {
  const found: RepeatFault[] = [];
  for (const { chain, duplicates } of groupJobs(history)) {
    if (chain.length < 2) continue;
    const gaps = chain
      .slice(1)
      .map((request, index) => daysBetween(chain[index].request_date, request.request_date));
    found.push({
      tag: chain[0].tag_no,
      description: chain[0].work_description,
      requests: chain.map((request) => ({ request_no: request.request_no, date: request.request_date })),
      gaps,
      average: Math.round(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length),
      duplicates: duplicates.map(({ request, of }) => ({
        request_no: request.request_no,
        date: request.request_date,
        of,
      })),
    });
  }
  return found.sort(
    (a, b) =>
      b.requests.length - a.requests.length ||
      b.requests[b.requests.length - 1].date.localeCompare(a.requests[a.requests.length - 1].date),
  );
}

/** What the timeline of a unit says about one request. */
export type JobMark = { kind: "repeat"; after: string; days: number } | { kind: "duplicate"; of: string };

/**
 * For every corrective request that repeats or duplicates an earlier one on the
 * same tag: a repeat (with the days since the previous request for the same job)
 * or a duplicate of the request that was still open. Same rule as repeatFaults.
 */
export function jobMarks<T extends RepeatInput>(history: T[]): Map<string, JobMark> {
  const marks = new Map<string, JobMark>();
  for (const { chain, duplicates } of groupJobs(history)) {
    chain.slice(1).forEach((request, index) => {
      const previous = chain[index];
      marks.set(request.request_no, {
        kind: "repeat",
        after: previous.request_no,
        days: daysBetween(previous.request_date, request.request_date),
      });
    });
    for (const { request, of } of duplicates) marks.set(request.request_no, { kind: "duplicate", of });
  }
  return marks;
}

/** Request numbers raised as a duplicate of a request that was still open. */
export function duplicateNumbers<T extends RepeatInput>(history: T[]): Set<string> {
  return new Set(
    groupJobs(history).flatMap((group) => group.duplicates.map(({ request }) => request.request_no)),
  );
}

/** A request or an accessory that the search found, and the unit it opens. */
export type UnitHint = { key: string; label: string; detail: string; unit: string };

/**
 * Searching a request number or an accessory tag opens the unit it belongs to.
 * These are the first few of them for one equipment.
 */
export function unitHints(
  group: EquipmentGroup,
  requests: WorkItem[],
  terms: string[],
  limit = 3,
): { hints: UnitHint[]; more: number } {
  const found: (UnitHint & { exact: boolean })[] = [];
  for (const request of requests) {
    if (matchesAnyTerm(request.request_no, terms)) {
      found.push({
        key: request.request_no,
        label: request.request_no,
        detail: `${sentenceCase(request.work_description)} · ${request.unit}`,
        unit: request.unit,
        exact: isExactRequestNumber(request, terms),
      });
    }
  }
  for (const unit of group.units) {
    for (const accessory of unit.accessories) {
      if (matchesAnyTerm(accessory.tag_no, terms)) {
        found.push({
          key: accessory.tag_no,
          label: accessory.tag_no,
          detail: `${sentenceCase(accessory.description)} · ${unit.tag_no}`,
          unit: unit.tag_no,
          exact: false,
        });
      }
    }
  }
  found.sort((a, b) => Number(b.exact) - Number(a.exact));
  return { hints: found.slice(0, limit), more: Math.max(found.length - limit, 0) };
}
