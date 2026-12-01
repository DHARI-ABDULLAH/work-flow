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

/** The step a request has reached, decided by request_step() in the database. */
export type Step =
  | "new"
  | "accepted"
  | "inspected"
  | "part_requested"
  | "not_in_stock"
  | "ordered"
  | "ready_at_store"
  | "sent"
  | "received_at_site"
  | "repairing"
  | "repair_complete"
  | "done"
  | "cancelled"
  | "unknown";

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
  step: Step;
};

/** The columns the Excel export of requests reads. */
export type ExportRequest = Pick<
  RequestRow,
  | "request_no"
  | "request_date"
  | "work_description"
  | "equipment_type"
  | "equipment"
  | "unit"
  | "tag_no"
  | "work_type"
  | "priority"
  | "status"
  | "action_by"
  | "equipment_stopped"
  | "spare_part"
  | "part_status"
  | "part_wait_hours"
  | "last_update"
  | "done_date"
>;

export type PartRow = {
  part_no: string;
  part_name: string;
  used_on: string | null;
  in_store: number;
  reserved: number;
  available: number;
  on_order: number;
  minimum_stock: number;
};

export type EquipmentRow = {
  tag_no: string;
  description: string;
  main_equipment: string;
  equipment: string;
  unit: string;
  running_status: "RUNNING" | "STANDBY" | "OUT OF SERVICE" | null;
  /** Service dates are kept on the main units only. */
  service_every_months: number | null;
  last_service: string | null;
  next_service: string | null;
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
