import type { EquipmentRow, PartRow, Priority } from "../types";

/** The columns of a request the advisor works from. Dates are yyyy-mm-dd (Kuwait time). */
export type AdvisorRequest = {
  request_no: string;
  request_date: string;
  work_description: string;
  equipment: string;
  unit: string;
  tag_no: string;
  work_type: "CORRECTIVE" | "PREVENTIVE" | "INSPECTION";
  status: "Pending" | "In Progress" | "Waiting Spare Part" | "Done" | "Cancelled";
  action_by: string | null;
  equipment_stopped: "YES" | "NO";
  spare_part: string | null;
  part_status: string | null;
  part_wait_hours: number | null;
  expected_date: string | null;
  done_date: string | null;
};

/** Everything the code needs to calculate the numbers. */
export type AdvisorInput = {
  /** Today in Kuwait, yyyy-mm-dd. */
  today: string;
  equipment: EquipmentRow[];
  requests: AdvisorRequest[];
  parts: PartRow[];
};

export type Confidence = "high" | "medium" | "low";

export type Recommendation = {
  title: string;
  priority: Priority;
  /** The decision, in one sentence. */
  action: string;
  reason: string;
  /** Request numbers the advice is based on. */
  evidence: string[];
  confidence: Confidence;
};

export type Advice = {
  recommendations: Recommendation[];
  meta?: {
    model: string;
    generated_at: string;
    scope: "role" | "unit";
    unit?: string;
    /** What was sent to the AI, in words with the real numbers ("79 open requests"). */
    inputs?: string[];
    /** Request numbers the AI cited that are not in the data; they were removed. */
    removed_evidence?: string[];
  };
};

/** An answer kept in the ai_answers table. */
export type SavedAdvice = { id: number; created_at: string; answer: Advice };

/** What the advice route sends back. */
export type AdviceResponse =
  | { ok: true; advice: Advice; savedAt: string; saved: boolean; note: string | null }
  | { ok: false; message: string };
