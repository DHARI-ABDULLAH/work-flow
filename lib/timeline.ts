import { formatDate, requestNumber } from "./format";
import type { HistoryItem } from "./equipment";

/**
 * The timeline of a unit: every request on the unit and its accessories, by month.
 * Pure functions, so the page can show the same months in the strip and in the list.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export type MonthColumn = {
  /** "2026-06", also used in the link from the strip to the list. */
  key: string;
  /** "Jun". */
  label: string;
  year: number;
  items: HistoryItem[];
};

const monthKey = (date: string) => date.slice(0, 7);

/** A planned job (service, calibration, planned inspection) rather than a fault. */
export const isService = (request: Pick<HistoryItem, "work_type">) => request.work_type === "PREVENTIVE";

/** The month after "2026-06" is "2026-07". */
function nextMonth(key: string): string {
  const [year, month] = key.split("-").map(Number);
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
}

/**
 * One column per month from the first month of the last 12 months (ending with
 * the current month) to the current month. A request older than that adds the
 * months it needs, so nothing is left off the strip.
 */
export function monthColumns(history: HistoryItem[], today: string): MonthColumn[] {
  const [year, month] = today.slice(0, 7).split("-").map(Number);
  const startOfWindow = month === 12 ? `${year}-01` : `${year - 1}-${String(month + 1).padStart(2, "0")}`;
  const earliest = history.reduce(
    (min, request) => (monthKey(request.request_date) < min ? monthKey(request.request_date) : min),
    startOfWindow,
  );
  const last = [monthKey(today), ...history.map((request) => monthKey(request.request_date))].sort().at(-1)!;

  const columns: MonthColumn[] = [];
  for (let key = earliest; key <= last; key = nextMonth(key)) {
    const [y, m] = key.split("-").map(Number);
    columns.push({
      key,
      label: MONTHS[m - 1],
      year: y,
      items: history.filter((request) => monthKey(request.request_date) === key).sort(newestFirst),
    });
  }
  return columns;
}

export function newestFirst(
  a: Pick<HistoryItem, "request_date" | "request_no">,
  b: Pick<HistoryItem, "request_date" | "request_no">,
) {
  return (
    b.request_date.localeCompare(a.request_date) || requestNumber(b.request_no) - requestNumber(a.request_no)
  );
}

/** "June 2026". */
export const monthTitle = (column: Pick<MonthColumn, "key">) => {
  const [year, month] = column.key.split("-").map(Number);
  return `${MONTH_NAMES[month - 1]} ${year}`;
};

export const dayText = (date: string) => formatDate(date);
