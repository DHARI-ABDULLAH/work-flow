import type ExcelJS from "exceljs";
import { sentenceCase, splitPart } from "../format";
import type { ExportRequest } from "../types";
import { DEPARTMENT_LABEL, PRIORITIES, PRIORITY_LABEL } from "../work";
import {
  addDataSheet,
  letterOf,
  newWorkbook,
  TYPE_LEGEND,
  writeLegend,
  setupPrint,
  styleCell,
  styleHeader,
  toneOf,
  writeHeading,
  writeNote,
  writeTitles,
  type CellTone,
  type CellValue,
  type Column,
  type DataSheet,
  type ExportMeta,
  type SheetRow,
} from "./sheet";
import { ALERT_RED, PRIORITY_TONE, STATUS_ORDER, STATUS_TONE, TYPE_LABEL, TYPE_ORDER, TYPE_TONE } from "./theme";

/** A calendar date from the database ("2026-11-26", already a Kuwait date) as a date cell. */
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

/**
 * Equipment type first (Crude, Gas, Water, Chemical, Utility, Well), then the most urgent
 * priority, then the newest request. The screen has no sort of its own, so the file always
 * has this order.
 */
export function sortRequests(requests: ExportRequest[]): ExportRequest[] {
  const typeRank = (type: string) => {
    const at = (TYPE_ORDER as readonly string[]).indexOf(type);
    return at === -1 ? TYPE_ORDER.length : at;
  };
  return [...requests].sort(
    (a, b) =>
      typeRank(a.equipment_type) - typeRank(b.equipment_type) ||
      PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority) ||
      b.request_date.localeCompare(a.request_date) ||
      b.request_no.localeCompare(a.request_no),
  );
}

const COLUMNS: Column[] = [
  { key: "request_no", header: "Request No" },
  { key: "request_date", header: "Request Date", align: "center", numFmt: "dd-mmm-yyyy" },
  { key: "work_description", header: "Work Description", wrap: true, maxWidth: 52 },
  { key: "equipment_type", header: "Equipment Type" },
  { key: "equipment", header: "Equipment", maxWidth: 28 },
  { key: "unit", header: "Unit" },
  { key: "tag_no", header: "Tag No" },
  { key: "work_type", header: "Work Type" },
  { key: "priority", header: "Priority" },
  { key: "status", header: "Status" },
  { key: "next_step", header: "Next step" },
  { key: "equipment_stopped", header: "Equipment Stopped" },
  { key: "spare_part", header: "Spare Part", maxWidth: 36 },
  { key: "part_status", header: "Part Status" },
  { key: "part_wait_hours", header: "Part Wait (Hours)", align: "center", numFmt: "0.0" },
  { key: "last_update", header: "Last Update", align: "center", numFmt: "dd-mmm-yyyy" },
  { key: "done_date", header: "Done Date", align: "center", numFmt: "dd-mmm-yyyy" },
];

/** A part that has waited longer than this many hours is shown in bold. */
const LONG_WAIT_HOURS = 48;

function toRow(request: ExportRequest): SheetRow {
  const typeTone = TYPE_TONE[request.equipment_type];
  const tones: Record<string, CellTone> = {
    priority: toneOf(PRIORITY_TONE[request.priority], true),
    status: toneOf(STATUS_TONE[request.status], true),
  };
  if (typeTone) {
    tones.equipment_type = toneOf(typeTone);
    tones.tag_no = toneOf(typeTone);
  }
  if (request.equipment_stopped === "YES") tones.equipment_stopped = { color: ALERT_RED, bold: true };
  if ((request.part_wait_hours ?? 0) > LONG_WAIT_HOURS) tones.part_wait_hours = { bold: true };

  const values: Record<string, CellValue> = {
    request_no: request.request_no,
    request_date: dateCell(request.request_date),
    work_description: sentenceCase(request.work_description),
    equipment_type: TYPE_LABEL[request.equipment_type] ?? sentenceCase(request.equipment_type),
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
  };
  return { values, tones };
}

/** The "Summary" sheet: counts by Equipment Type and Status, and by Priority, as formulas on the data sheet. */
function addSummary(
  workbook: ExcelJS.Workbook,
  data: DataSheet,
  requests: ExportRequest[],
  meta: ExportMeta,
): void {
  const sheet = workbook.addWorksheet("Summary", { views: [{ showGridLines: false }] });
  writeTitles(sheet, "Work Flow - Requests Summary", meta.details);
  sheet.getColumn(1).width = 22;
  for (let column = 2; column <= 8; column += 1) sheet.getColumn(column).width = 19;

  const range = (key: string) => `Requests!$${data.letter(key)}$${data.first}:$${data.letter(key)}$${data.last}`;
  const typeRange = range("equipment_type");
  const statusRange = range("status");
  const priorityRange = range("priority");

  // Equipment Type x Status
  writeHeading(sheet, "A4", "Requests by Equipment Type and Status");
  const header = sheet.getRow(5);
  header.height = 22;
  ["Equipment Type", ...STATUS_ORDER, "Total"].forEach((text, index) => {
    const cell = header.getCell(index + 1);
    cell.value = text;
    styleHeader(cell);
  });

  const typeRows = TYPE_ORDER.map((type) => ({ type, label: TYPE_LABEL[type] }));
  typeRows.forEach(({ type, label }, index) => {
    const row = 6 + index;
    sheet.getRow(row).height = 18;
    const name = sheet.getCell(`A${row}`);
    name.value = label;
    styleCell(name, { tone: toneOf(TYPE_TONE[type]) });
    STATUS_ORDER.forEach((status, statusIndex) => {
      const cell = sheet.getCell(`${letterOf(statusIndex + 2)}${row}`);
      const result = requests.filter(
        (request) => (TYPE_LABEL[request.equipment_type] ?? "") === label && request.status === status,
      ).length;
      cell.value = {
        formula: `COUNTIFS(${typeRange},$A${row},${statusRange},${letterOf(statusIndex + 2)}$5)`,
        result,
      };
      styleCell(cell, { align: "center", numFmt: "0" });
    });
    const total = sheet.getCell(`G${row}`);
    const rowTotal = requests.filter((request) => (TYPE_LABEL[request.equipment_type] ?? "") === label).length;
    total.value = { formula: `SUM(B${row}:F${row})`, result: rowTotal };
    styleCell(total, { align: "center", numFmt: "0", bold: true });
  });

  const totalRow = 6 + typeRows.length;
  sheet.getRow(totalRow).height = 18;
  const totalLabel = sheet.getCell(`A${totalRow}`);
  totalLabel.value = "Total";
  styleCell(totalLabel, { bold: true });
  for (let column = 2; column <= 7; column += 1) {
    const letter = letterOf(column);
    const cell = sheet.getCell(`${letter}${totalRow}`);
    const result =
      column === 7
        ? requests.filter((request) => TYPE_LABEL[request.equipment_type]).length
        : requests.filter(
            (request) => TYPE_LABEL[request.equipment_type] && request.status === STATUS_ORDER[column - 2],
          ).length;
    cell.value = { formula: `SUM(${letter}6:${letter}${totalRow - 1})`, result };
    styleCell(cell, { align: "center", numFmt: "0", bold: true });
  }

  // Priority
  const priorityTop = totalRow + 2;
  writeHeading(sheet, `A${priorityTop}`, "Requests by Priority");
  const priorityHeader = sheet.getRow(priorityTop + 1);
  priorityHeader.height = 22;
  ["Priority", "Requests"].forEach((text, index) => {
    const cell = priorityHeader.getCell(index + 1);
    cell.value = text;
    styleHeader(cell);
  });
  PRIORITIES.forEach((priority, index) => {
    const row = priorityTop + 2 + index;
    sheet.getRow(row).height = 18;
    const name = sheet.getCell(`A${row}`);
    name.value = PRIORITY_LABEL[priority];
    styleCell(name, { tone: toneOf(PRIORITY_TONE[priority], true) });
    const count = sheet.getCell(`B${row}`);
    count.value = {
      formula: `COUNTIF(${priorityRange},$A${row})`,
      result: requests.filter((request) => request.priority === priority).length,
    };
    styleCell(count, { align: "center", numFmt: "0" });
  });
  const priorityTotal = priorityTop + 2 + PRIORITIES.length;
  sheet.getRow(priorityTotal).height = 18;
  const priorityLabel = sheet.getCell(`A${priorityTotal}`);
  priorityLabel.value = "Total";
  styleCell(priorityLabel, { bold: true });
  const priorityCount = sheet.getCell(`B${priorityTotal}`);
  priorityCount.value = {
    formula: `SUM(B${priorityTop + 2}:B${priorityTotal - 1})`,
    result: requests.length,
  };
  styleCell(priorityCount, { align: "center", numFmt: "0", bold: true });

  writeNote(sheet, `A${priorityTotal + 1}`, "Counts are formulas on the Requests sheet and cover every exported row.");

  writeLegend(sheet, priorityTotal + 3, [
    TYPE_LEGEND,
    {
      label: "Status",
      items: STATUS_ORDER.map((status) => ({ text: status, fill: STATUS_TONE[status].fill, color: STATUS_TONE[status].text })),
    },
  ]);
  setupPrint(sheet);
}

/** The requests in the sorted order, as an .xlsx file: sheet "Requests" and sheet "Summary". */
export async function requestsWorkbook(requests: ExportRequest[], meta: ExportMeta): Promise<Buffer> {
  const sorted = sortRequests(requests);
  const workbook = newWorkbook();
  const data = addDataSheet(workbook, {
    name: "Requests",
    title: "Work Flow - Requests",
    meta,
    columns: COLUMNS,
    rows: sorted.map(toRow),
  });
  addSummary(workbook, data, sorted, meta);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
