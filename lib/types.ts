export type Status = "Pending" | "In Progress" | "Waiting Spare Part" | "Done" | "Cancelled";
export type Priority = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
export type Department = "OPERATIONS" | "MAINTENANCE" | "STORE";
export type PartStatus =
  | "STORE CHECKING"
  | "READY AT STORE"
  | "NOT IN STOCK"
  | "ORDERED FROM SUPPLIER"
  | "ON THE WAY"
  | "RECEIVED AT SITE"
  | "INSTALLED";

/** One row of the requests_with_priority view. Dates are yyyy-mm-dd. */
export type RequestRow = {
  request_no: string;
  request_date: string;
  work_description: string;
  equipment_type: string;
  equipment: string;
  unit: string;
  tag_no: string;
  work_type: "CORRECTIVE" | "PREVENTIVE" | "INSPECTION";
  status: Status;
  action_by: Department | null;
  equipment_stopped: "YES" | "NO";
  spare_part: string | null;
  part_status: PartStatus | null;
  part_wait_hours: number | null;
  expected_date: string | null;
  last_update: string;
  done_date: string | null;
  remarks: string;
  units_left: number;
  priority: Priority;
};

export type EventRow = {
  id: number;
  request_no: string;
  at: string;
  role: string;
  action: string;
  note: string | null;
};

/** A read that never throws: either the data, or a message to show. */
export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; title: string; detail: string | null };
