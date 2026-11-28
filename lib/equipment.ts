import { requestNumber, sentenceCase } from "./format";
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

export type RepeatFault = {
  tag: string;
  description: string;
  /** Oldest first. */
  requests: { request_no: string; date: string }[];
  /** Days between one request and the next. */
  gaps: number[];
  average: number;
};

function daysBetween(from: string, to: string): number {
  const parse = (value: string) => {
    const [year, month, day] = value.slice(0, 10).split("-").map(Number);
    return Date.UTC(year, month - 1, day);
  };
  return Math.round((parse(to) - parse(from)) / 86_400_000);
}

/**
 * The same fault on the same tag more than once: a corrective job with the same
 * description. Cancelled requests are not counted, and planned work (service,
 * inspection) repeats on purpose, so it is not a fault.
 */
export function repeatFaults(history: HistoryItem[]): RepeatFault[] {
  const groups = new Map<string, HistoryItem[]>();
  for (const request of history) {
    if (request.work_type !== "CORRECTIVE" || request.status === "Cancelled") continue;
    const key = `${request.tag_no}\u0000${request.work_description}`;
    groups.set(key, [...(groups.get(key) ?? []), request]);
  }

  const found: RepeatFault[] = [];
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort(
      (a, b) =>
        a.request_date.localeCompare(b.request_date) || requestNumber(a.request_no) - requestNumber(b.request_no),
    );
    const gaps = sorted.slice(1).map((request, index) => daysBetween(sorted[index].request_date, request.request_date));
    found.push({
      tag: sorted[0].tag_no,
      description: sorted[0].work_description,
      requests: sorted.map((request) => ({ request_no: request.request_no, date: request.request_date })),
      gaps,
      average: Math.round(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length),
    });
  }
  return found.sort(
    (a, b) =>
      b.requests.length - a.requests.length ||
      b.requests[b.requests.length - 1].date.localeCompare(a.requests[a.requests.length - 1].date),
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
