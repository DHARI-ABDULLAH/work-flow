import { PRIORITY_LABEL } from "@/lib/work";
import type { Priority, Status } from "@/lib/types";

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
