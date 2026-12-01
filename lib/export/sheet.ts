import ExcelJS from "exceljs";
import { BORDER, INK, MUTED, NAVY, TYPE_LABEL, TYPE_ORDER, TYPE_TONE, WHITE, ZEBRA, type Tone } from "./theme";

/** Where the data starts: title on row 1, details on row 2, row 3 empty, header on row 4. */
export const HEADER_ROW = 4;
export const FIRST_ROW = 5;

const FONT = "Arial";
const THIN = { style: "thin", color: { argb: BORDER } } as const;
const BORDERS = { top: THIN, left: THIN, bottom: THIN, right: THIN } as const;

export type Column = {
  key: string;
  header: string;
  /** Text is left, numbers and dates are centred. */
  align?: "left" | "center";
  numFmt?: string;
  /** Only the work description wraps. */
  wrap?: boolean;
  /** The widest the column may get. */
  maxWidth?: number;
};

export type CellValue = string | number | Date | null;
export type CellTone = { fill?: string; color?: string; bold?: boolean };
export type SheetRow = { values: Record<string, CellValue>; tones?: Record<string, CellTone> };

export type ExportMeta = {
  /** "Exported 01-Dec-2026 12:56 · Engineer · filters: ..." */
  details: string;
};

/** A new workbook. Excel works the formulas out again when it opens the file. */
export function newWorkbook(): ExcelJS.Workbook {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Work Flow";
  workbook.created = new Date();
  workbook.calcProperties = { fullCalcOnLoad: true };
  return workbook;
}

/** A tone as the style of a cell. */
export function toneOf(tone: Tone, bold = false): CellTone {
  return { fill: tone.fill, color: tone.text, bold };
}

/** Letter of a column: 1 -> A. */
export function letterOf(index: number): string {
  return String.fromCharCode(64 + index);
}

function shownLength(value: CellValue): number {
  if (value === null) return 0;
  if (value instanceof Date) return 11;
  return String(value).length;
}

function fill(argb: string): ExcelJS.Fill {
  return { type: "pattern", pattern: "solid", fgColor: { argb } };
}

/** Title (row 1) and the line under it (row 2) of a sheet. */
export function writeTitles(sheet: ExcelJS.Worksheet, title: string, details: string): void {
  const heading = sheet.getCell("A1");
  heading.value = title;
  heading.font = { name: FONT, size: 16, bold: true, color: { argb: NAVY } };
  heading.alignment = { vertical: "middle", horizontal: "left" };
  sheet.getRow(1).height = 28;

  const line = sheet.getCell("A2");
  line.value = details;
  line.font = { name: FONT, size: 10, color: { argb: MUTED } };
  line.alignment = { vertical: "middle", horizontal: "left" };
  sheet.getRow(2).height = 18;
  sheet.getRow(3).height = 8;
}

/** The print setup every sheet has: landscape, one page wide, "Page X of Y". */
export function setupPrint(sheet: ExcelJS.Worksheet, repeatRow?: number): void {
  sheet.pageSetup = {
    orientation: "landscape",
    paperSize: 9,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.3, footer: 0.3 },
    ...(repeatRow ? { printTitlesRow: `${repeatRow}:${repeatRow}` } : {}),
  };
  sheet.headerFooter = { oddFooter: "&C&\"Arial,Regular\"&9Page &P of &N" };
}

/** One cell of a table: Arial 10, thin light borders, centred vertically. */
export function styleCell(
  cell: ExcelJS.Cell,
  options: { align?: "left" | "center"; numFmt?: string; wrap?: boolean; tone?: CellTone; bold?: boolean } = {},
): void {
  cell.font = {
    name: FONT,
    size: 10,
    bold: options.tone?.bold ?? options.bold ?? false,
    color: { argb: options.tone?.color ?? INK },
  };
  if (options.tone?.fill) cell.fill = fill(options.tone.fill);
  cell.alignment = { vertical: "middle", horizontal: options.align ?? "left", wrapText: options.wrap ?? false };
  cell.border = BORDERS;
  if (options.numFmt) cell.numFmt = options.numFmt;
}

/** A header cell of a table: navy fill, bold white text, centred. */
export function styleHeader(cell: ExcelJS.Cell): void {
  cell.font = { name: FONT, size: 10, bold: true, color: { argb: WHITE } };
  cell.fill = fill(NAVY);
  cell.alignment = { vertical: "middle", horizontal: "center", wrapText: false };
  cell.border = BORDERS;
}

export type DataSheet = {
  sheet: ExcelJS.Worksheet;
  /** First and last data row (1-based). */
  first: number;
  last: number;
  /** Letter of a column, from its key. */
  letter: (key: string) => string;
};

/**
 * One data sheet. Row 1 title, row 2 what was exported, row 3 empty, row 4 the header
 * (navy, frozen with the titles, filters on), data from row 5 with light zebra rows.
 * The row order is the order of `rows`.
 */
export function addDataSheet(
  workbook: ExcelJS.Workbook,
  options: { name: string; title: string; meta: ExportMeta; columns: Column[]; rows: SheetRow[] },
): DataSheet {
  const { columns, rows } = options;
  const sheet = workbook.addWorksheet(options.name, {
    views: [{ state: "frozen", ySplit: HEADER_ROW, showGridLines: false }],
  });
  writeTitles(sheet, options.title, options.meta.details);

  // Widths fit the content, with a sensible maximum. The header gets room for its filter arrow.
  const widths = columns.map((column) => {
    const longest = rows.reduce((most, row) => Math.max(most, shownLength(row.values[column.key] ?? null)), 0);
    // Bold header letters are wider than the content's, and the filter arrow needs room.
    const wanted = Math.max(Math.ceil(column.header.length * 1.2) + 4, longest + 2, 10);
    return Math.min(column.maxWidth ?? 40, wanted);
  });
  columns.forEach((_, index) => {
    sheet.getColumn(index + 1).width = widths[index];
  });

  const header = sheet.getRow(HEADER_ROW);
  header.height = 22;
  columns.forEach((column, index) => {
    const cell = header.getCell(index + 1);
    cell.value = column.header;
    styleHeader(cell);
  });

  rows.forEach((row, rowIndex) => {
    const excelRow = sheet.getRow(FIRST_ROW + rowIndex);
    let lines = 1;
    columns.forEach((column, index) => {
      const value = row.values[column.key] ?? null;
      const cell = excelRow.getCell(index + 1);
      cell.value = value;
      const tone = row.tones?.[column.key];
      const zebra = rowIndex % 2 === 1 ? { fill: ZEBRA } : undefined;
      styleCell(cell, {
        align: column.align,
        numFmt: column.numFmt,
        wrap: column.wrap,
        tone: tone ? { ...tone, fill: tone.fill ?? zebra?.fill } : zebra,
      });
      if (column.wrap && typeof value === "string") {
        // Arial 10 letters are narrower than the "0" the column width is measured in.
        lines = Math.max(lines, Math.ceil((value.length * 0.85) / Math.max(widths[index] - 1, 1)));
      }
    });
    excelRow.height = Math.max(18, lines * 13 + 5);
  });

  sheet.autoFilter = { from: { row: HEADER_ROW, column: 1 }, to: { row: HEADER_ROW, column: columns.length } };
  setupPrint(sheet, HEADER_ROW);

  const last = FIRST_ROW + rows.length - 1;
  return {
    sheet,
    first: FIRST_ROW,
    last,
    letter: (key) => letterOf(columns.findIndex((column) => column.key === key) + 1),
  };
}

/** A heading above a table of a summary sheet. */
export function writeHeading(sheet: ExcelJS.Worksheet, address: string, text: string): void {
  const cell = sheet.getCell(address);
  cell.value = text;
  cell.font = { name: FONT, size: 11, bold: true, color: { argb: NAVY } };
  cell.alignment = { vertical: "middle", horizontal: "left" };
}

/** A small note in muted grey. */
export function writeNote(sheet: ExcelJS.Worksheet, address: string, text: string): void {
  const cell = sheet.getCell(address);
  cell.value = text;
  cell.font = { name: FONT, size: 9, italic: true, color: { argb: MUTED } };
  cell.alignment = { vertical: "middle", horizontal: "left" };
}

/** Writes the colours of the six types and the statuses so a reader can find their meaning. */
export function writeLegend(
  sheet: ExcelJS.Worksheet,
  startRow: number,
  groups: { label: string; items: { text: string; fill: string; color: string; bold?: boolean }[] }[],
): number {
  writeHeading(sheet, `A${startRow}`, "Legend");
  let row = startRow + 1;
  for (const group of groups) {
    const label = sheet.getCell(`A${row}`);
    label.value = group.label;
    styleCell(label, { bold: true });
    group.items.forEach((item, index) => {
      const cell = sheet.getCell(`${letterOf(index + 2)}${row}`);
      cell.value = item.text;
      styleCell(cell, { align: "center", tone: { fill: item.fill, color: item.color, bold: item.bold } });
    });
    sheet.getRow(row).height = 18;
    row += 1;
  }
  return row;
}

/** The legend rows for the six types. */
export const TYPE_LEGEND = {
  label: "Equipment Type",
  items: TYPE_ORDER.map((type) => ({ text: TYPE_LABEL[type], fill: TYPE_TONE[type].fill, color: TYPE_TONE[type].text })),
};

