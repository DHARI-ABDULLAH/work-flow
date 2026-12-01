import "server-only";
import ExcelJS from "exceljs";
import { sentenceCase, splitPart } from "./format";
import { isBelowMinimum } from "./stock";
import type { ExportRequest, PartRow } from "./types";
import { DEPARTMENT_LABEL, PRIORITY_LABEL } from "./work";

const NAVY = "FF1F3864";
const WHITE = "FFFFFFFF";
const DATE_FORMAT = "dd-mmm-yyyy";

/**
 * A calendar date from the database ("2026-11-26") as a date cell. The database dates are
 * already Kuwait dates, so the day is kept as it is: Excel stores a date without a time zone.
 */
function dateCell(value: string | null): Date | null {
  const match = value ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  return match ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))) : null;
}

/** Who has the next step, without the date of a closed request (that has its own column). */
function nextStepText(request: Pick<ExportRequest, "status" | "action_by">): string {
  if (request.status === "Done" || request.status === "Cancelled") return request.status;
  return request.action_by ? DEPARTMENT_LABEL[request.action_by] : "Not set";
}

function sparePartText(value: string | null): string {
  const part = splitPart(value);
  return part ? [part.partNo, sentenceCase(part.partName)].filter(Boolean).join(" ") : "";
}

type Column = { header: string; key: string; width: number; date?: true; number?: string };

/** One sheet: a navy header row (bold, white, frozen, with filters) and the rows under it. */
async function buildWorkbook(sheetName: string, columns: Column[], rows: Record<string, unknown>[]) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Work Flow";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(sheetName, { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = columns.map((column) => ({
    header: column.header,
    key: column.key,
    width: column.width,
    style: column.date
      ? { numFmt: DATE_FORMAT, alignment: { horizontal: "left" as const } }
      : column.number
        ? { numFmt: column.number }
        : {},
  }));
  rows.forEach((row) => sheet.addRow(row));

  const header = sheet.getRow(1);
  header.height = 22;
  header.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: WHITE } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
    cell.alignment = { vertical: "middle", horizontal: "left" };
  });
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

const REQUEST_COLUMNS: Column[] = [
  { header: "Request No", key: "request_no", width: 13 },
  { header: "Request Date", key: "request_date", width: 14, date: true },
  { header: "Work Description", key: "work_description", width: 48 },
  { header: "Equipment", key: "equipment", width: 26 },
  { header: "Unit", key: "unit", width: 12 },
  { header: "Tag No", key: "tag_no", width: 14 },
  { header: "Work Type", key: "work_type", width: 13 },
  { header: "Priority", key: "priority", width: 11 },
  { header: "Status", key: "status", width: 20 },
  { header: "Next step", key: "next_step", width: 16 },
  { header: "Equipment Stopped", key: "equipment_stopped", width: 18 },
  { header: "Spare Part", key: "spare_part", width: 36 },
  { header: "Part Status", key: "part_status", width: 24 },
  { header: "Part Wait (Hours)", key: "part_wait_hours", width: 17, number: "0.0" },
  { header: "Last Update", key: "last_update", width: 14, date: true },
  { header: "Done Date", key: "done_date", width: 14, date: true },
];

/** The requests in the order given, as an .xlsx file with one sheet "Requests". */
export function requestsWorkbook(requests: ExportRequest[]): Promise<Buffer> {
  return buildWorkbook(
    "Requests",
    REQUEST_COLUMNS,
    requests.map((request) => ({
      request_no: request.request_no,
      request_date: dateCell(request.request_date),
      work_description: sentenceCase(request.work_description),
      equipment: sentenceCase(request.equipment),
      unit: request.unit,
      tag_no: request.tag_no,
      work_type: sentenceCase(request.work_type),
      priority: PRIORITY_LABEL[request.priority],
      status: request.status,
      next_step: nextStepText(request),
      equipment_stopped: request.equipment_stopped === "YES" ? "Yes" : "No",
      spare_part: sparePartText(request.spare_part),
      part_status: request.part_status ?? "",
      part_wait_hours: request.part_wait_hours,
      last_update: dateCell(request.last_update),
      done_date: dateCell(request.done_date),
    })),
  );
}

const PART_COLUMNS: Column[] = [
  { header: "Code", key: "part_no", width: 10 },
  { header: "Part", key: "part_name", width: 44 },
  { header: "In store", key: "in_store", width: 11, number: "0" },
  { header: "Reserved", key: "reserved", width: 11, number: "0" },
  { header: "Available", key: "available", width: 11, number: "0" },
  { header: "On order", key: "on_order", width: 11, number: "0" },
  { header: "Minimum", key: "minimum_stock", width: 11, number: "0" },
  { header: "Status", key: "status", width: 16 },
];

/** The spare parts in the order given, as an .xlsx file with one sheet "Spare Parts". */
export function partsWorkbook(parts: PartRow[]): Promise<Buffer> {
  return buildWorkbook(
    "Spare Parts",
    PART_COLUMNS,
    parts.map((part) => ({
      part_no: part.part_no,
      part_name: sentenceCase(part.part_name),
      in_store: part.in_store,
      reserved: part.reserved,
      available: part.available,
      on_order: part.on_order,
      minimum_stock: part.minimum_stock,
      status: isBelowMinimum(part) ? "Below minimum" : "OK",
    })),
  );
}
