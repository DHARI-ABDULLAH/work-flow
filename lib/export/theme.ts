import type { Priority, Status } from "../types";

/** Colours of the Excel files, as ARGB. They match the app (app/globals.css) and the brief, section 10. */
export const NAVY = "FF1F3864";
export const WHITE = "FFFFFFFF";
export const INK = "FF1B2430";
export const MUTED = "FF5B6875";
export const BORDER = "FFD5DAE0";
export const ZEBRA = "FFF6F8FA";
/** Red text for alerts: the same red as the Critical chip. */
export const ALERT_RED = "FFC00000";

/** A fill and the dark text of the same family that goes on it. */
export type Tone = { fill: string; text: string };

/** The equipment types, in the order the summaries list them. */
export const TYPE_ORDER = ["CRUDE", "GAS", "WATER", "CHEMICAL", "UTILITY", "WELL"] as const;

export const TYPE_LABEL: Record<string, string> = {
  CRUDE: "Crude",
  GAS: "Gas",
  WATER: "Water",
  CHEMICAL: "Chemical",
  UTILITY: "Utility",
  WELL: "Well",
};

/** The colour of each service type. */
export const TYPE_TONE: Record<string, Tone> = {
  CRUDE: { fill: "FFF3E2CC", text: "FF6B4318" },
  GAS: { fill: "FFFFF3BF", text: "FF6B5600" },
  WATER: { fill: "FFD9EAF9", text: "FF1F4E79" },
  CHEMICAL: { fill: "FFE8DDF5", text: "FF4B2E83" },
  UTILITY: { fill: "FFE6E9ED", text: "FF3D4852" },
  WELL: { fill: "FFDCEEDD", text: "FF2F5D34" },
};

/** The status chips of the app. */
export const STATUS_TONE: Record<Status, Tone> = {
  Pending: { fill: "FFBDD7EE", text: "FF1F4E9A" },
  "In Progress": { fill: "FFFCE4B6", text: "FF9A4A0E" },
  "Waiting Spare Part": { fill: "FFE4D7F5", text: "FF6A3FA0" },
  Done: { fill: "FFD5E8D4", text: "FF2E7D32" },
  Cancelled: { fill: "FFF8CBD0", text: "FFA00000" },
};

export const STATUS_ORDER: Status[] = ["Pending", "In Progress", "Waiting Spare Part", "Done", "Cancelled"];

/** The priority chips of the app. */
export const PRIORITY_TONE: Record<Priority, Tone> = {
  CRITICAL: { fill: "FFC00000", text: "FFFFFFFF" },
  HIGH: { fill: "FFF8CBAD", text: "FF9C2B00" },
  MEDIUM: { fill: "FFFFF2CC", text: "FF5C4400" },
  LOW: { fill: "FFE2EFDA", text: "FF254016" },
};

/** Stock status of a spare part. */
export const BELOW_MINIMUM_TONE: Tone = { fill: "FFF8CBD0", text: "FFA00000" };
export const STOCK_OK_TONE: Tone = { fill: "FFD5E8D4", text: "FF2E7D32" };
