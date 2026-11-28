import { COVER_LABEL, type Cover } from "@/lib/equipment";
import type { EquipmentRow, Priority, Status } from "@/lib/types";
import { PRIORITY_LABEL } from "@/lib/work";

type RunningStatusValue = NonNullable<EquipmentRow["running_status"]>;

const CHIP = "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap";

const STATUS_STYLE: Record<Status, string> = {
  Done: "bg-done-bg text-done-fg",
  Pending: "bg-pending-bg text-pending-fg",
  "In Progress": "bg-progress-bg text-progress-fg",
  "Waiting Spare Part": "bg-waiting-bg text-waiting-fg",
  Cancelled: "bg-cancelled-bg text-cancelled-fg",
};

const PRIORITY_STYLE: Record<Priority, string> = {
  CRITICAL: "bg-critical-bg text-critical-fg",
  HIGH: "bg-high-bg text-high-fg",
  MEDIUM: "bg-medium-bg text-medium-fg",
  LOW: "bg-low-bg text-low-fg",
};

export function StatusChip({ status }: { status: Status }) {
  return <span className={`${CHIP} ${STATUS_STYLE[status] ?? "bg-page text-muted"}`}>{status}</span>;
}

const COVER_STYLE: Record<Cover, string> = {
  NONE: "bg-critical-bg text-critical-fg",
  SPARE_DOWN: "bg-high-bg text-high-fg",
  FULL: "bg-low-bg text-low-fg",
};

/** How well an equipment is covered: Full cover, Spare unit down or No standby. */
export function CoverChip({ cover }: { cover: Cover }) {
  return <span className={`${CHIP} ${COVER_STYLE[cover]}`}>{COVER_LABEL[cover]}</span>;
}

/** A service date that has passed. The number of days is left out when it is not known. */
export function OverdueChip({ days }: { days: number | null }) {
  const text = days === null ? "Overdue" : `Overdue ${days} ${days === 1 ? "day" : "days"}`;
  return <span className={`${CHIP} bg-high-bg text-high-fg`}>{text}</span>;
}

/** A unit's running status. Only a unit that is out of service is marked. */
export function RunningStatus({ status }: { status: RunningStatusValue | null }) {
  if (status === "OUT OF SERVICE") {
    return <span className={`${CHIP} bg-cancelled-bg text-cancelled-fg`}>Out of service</span>;
  }
  if (status === "STANDBY") return <span className="text-sm text-muted">Standby</span>;
  if (status === "RUNNING") return <span className="text-sm text-ink">Running</span>;
  return null;
}

/** Marks a spare part with fewer in store than the minimum stock. */
export function BelowMinimumChip() {
  return <span className={`${CHIP} bg-high-bg text-high-fg`}>Below minimum</span>;
}

export function PriorityChip({ priority }: { priority: Priority }) {
  return (
    <span className={`${CHIP} ${PRIORITY_STYLE[priority] ?? "bg-page text-muted"}`}>
      <span className="sr-only">Priority: </span>
      {PRIORITY_LABEL[priority] ?? priority}
    </span>
  );
}
