import { formatDate, requestNumber } from "./format";
import type { RoleId } from "./roles";
import type { Department, Priority, RequestRow, Status } from "./types";

export const STATUSES: Status[] = ["Pending", "In Progress", "Waiting Spare Part", "Done", "Cancelled"];
export const PRIORITIES: Priority[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

export const PRIORITY_LABEL: Record<Priority, string> = {
  CRITICAL: "Critical",
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
};

export const DEPARTMENT_LABEL: Record<Department, string> = {
  OPERATIONS: "Operations",
  MAINTENANCE: "Maintenance",
  STORE: "Store",
};

/** Every equipment has three units. */
export const UNITS_PER_EQUIPMENT = 3;

/** The fields the My work list needs. */
export type WorkItem = Pick<
  RequestRow,
  | "request_no"
  | "work_description"
  | "equipment"
  | "unit"
  | "tag_no"
  | "status"
  | "action_by"
  | "equipment_stopped"
  | "spare_part"
  | "part_status"
  | "remarks"
  | "priority"
  | "step"
  | "last_update"
  | "done_date"
>;

export function isOpen(request: Pick<RequestRow, "status">): boolean {
  return request.status !== "Done" && request.status !== "Cancelled";
}

/** Who has the next step, in a few words. Same text for every role. */
export function nextStep(request: Pick<RequestRow, "status" | "action_by" | "done_date">): string {
  if (request.status === "Done") return `Done ${formatDate(request.done_date)}`.trim();
  if (request.status === "Cancelled") return "Cancelled";
  return request.action_by ? `Next step: ${DEPARTMENT_LABEL[request.action_by]}` : "Next step: not set";
}

export type Tile = {
  id: string;
  label: string;
  match: (request: WorkItem) => boolean;
  /** The number on the tile when it is not simply the number of requests. */
  count?: (matching: WorkItem[]) => number;
};

/**
 * Count tiles on My work, per role. They are the filter: one is always selected,
 * and the first one is the person's own work (the requests whose next step is
 * their role). "All open" shows everything that is not closed.
 */
export const TILES: Record<RoleId, Tile[]> = {
  operator: [
    { id: "with-me", label: "Waiting my confirmation", match: (r) => r.action_by === "OPERATIONS" },
    {
      id: "out-of-service",
      label: "Equipment out of service",
      match: (r) => isOpen(r) && r.equipment_stopped === "YES",
      count: (matching) => new Set(matching.map((r) => r.unit)).size,
    },
    { id: "open", label: "All open requests", match: (r) => isOpen(r) },
  ],
  engineer: [
    { id: "with-me", label: "With me now", match: (r) => r.action_by === "MAINTENANCE" },
    { id: "waiting-part", label: "Waiting spare part", match: (r) => r.status === "Waiting Spare Part" },
    {
      id: "part-at-site",
      label: "Part at site, ready to start",
      match: (r) => r.step === "received_at_site",
    },
    { id: "open", label: "All open", match: (r) => isOpen(r) },
  ],
  store_keeper: [
    { id: "with-me", label: "With me now", match: (r) => r.action_by === "STORE" },
    { id: "to-check", label: "To check", match: (r) => r.part_status === "STORE CHECKING" },
    { id: "ready-to-send", label: "Ready to send", match: (r) => r.part_status === "READY AT STORE" },
    {
      id: "on-order",
      label: "On supplier order",
      match: (r) => r.part_status === "ORDERED FROM SUPPLIER",
    },
    { id: "open", label: "All open", match: (r) => isOpen(r) },
  ],
};

/** The tile My work opens on: the requests whose next step is this role. */
export const DEFAULT_TILE = "with-me";

export type StatusFilter = "open" | "all" | Status;
export type PriorityFilter = "all" | Priority;

export function matchesStatus(request: WorkItem, filter: StatusFilter): boolean {
  if (filter === "all") return true;
  if (filter === "open") return isOpen(request);
  return request.status === filter;
}

/** Open work first, most urgent first, then the most recently updated. */
export function sortForWork<T extends WorkItem>(requests: T[]): T[] {
  const rank = (r: T) => (isOpen(r) ? PRIORITIES.indexOf(r.priority) : PRIORITIES.length);
  return [...requests].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      b.last_update.localeCompare(a.last_update) ||
      requestNumber(b.request_no) - requestNumber(a.request_no),
  );
}

/** One plain sentence saying why the request has its priority. */
export function priorityReason(request: Pick<RequestRow, "priority" | "units_left" | "status">): string {
  const left = `${request.units_left} of ${UNITS_PER_EQUIPMENT} units available`;
  switch (request.priority) {
    case "CRITICAL":
      return `Equipment stopped and no standby left (${left}).`;
    case "HIGH":
      return isOpen(request)
        ? `Equipment stopped, standby still covering (${left}).`
        : "Equipment was stopped for this job.";
    case "MEDIUM":
      return "Corrective work. Equipment still available.";
    default:
      return "Planned work. Equipment still available.";
  }
}
