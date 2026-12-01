import type ExcelJS from "exceljs";
import { sentenceCase } from "../format";
import { isBelowMinimum, usedOn } from "../stock";
import type { PartRow } from "../types";
import {
  addDataSheet,
  newWorkbook,
  setupPrint,
  styleCell,
  styleHeader,
  toneOf,
  TYPE_LEGEND,
  writeHeading,
  writeLegend,
  writeNote,
  writeTitles,
  type CellTone,
  type Column,
  type DataSheet,
  type ExportMeta,
  type SheetRow,
} from "./sheet";
import {
  ALERT_RED,
  BELOW_MINIMUM_TONE,
  STOCK_OK_TONE,
  TYPE_LABEL,
  TYPE_ORDER,
  TYPE_TONE,
} from "./theme";

const BELOW = "Below minimum";
const OK = "OK";

/** equipment name -> equipment type ("DRY TANK" -> "CRUDE"), from the equipment table. */
export type TypeOfEquipment = Map<string, string>;

/**
 * The equipment type of a spare part: the type of the first equipment in its "Used on" list.
 * A short name such as "TANK" matches "DRY TANK" and "WET TANK". Null when none is known.
 */
export function partType(usedOnText: string | null, typeOf: TypeOfEquipment): string | null {
  const names = (usedOnText ?? "")
    .split(";")
    .map((name) => name.trim().toUpperCase())
    .filter(Boolean);
  for (const name of names) {
    const exact = typeOf.get(name);
    if (exact) return exact;
    for (const [equipment, type] of typeOf) if (equipment.endsWith(` ${name}`)) return type;
  }
  return null;
}

const COLUMNS: Column[] = [
  { key: "part_no", header: "Code" },
  { key: "part_name", header: "Part", maxWidth: 34 },
  { key: "used_on", header: "Used on", maxWidth: 72 },
  { key: "equipment_type", header: "Equipment Type" },
  { key: "in_store", header: "In store", align: "center", numFmt: "0" },
  { key: "reserved", header: "Reserved", align: "center", numFmt: "0" },
  { key: "available", header: "Available", align: "center", numFmt: "0" },
  { key: "on_order", header: "On order", align: "center", numFmt: "0" },
  { key: "minimum_stock", header: "Minimum", align: "center", numFmt: "0" },
  { key: "status", header: "Status" },
];

function toRow(part: PartRow, type: string | null): SheetRow {
  const below = isBelowMinimum(part);
  const tones: Record<string, CellTone> = {
    status: toneOf(below ? BELOW_MINIMUM_TONE : STOCK_OK_TONE, below),
  };
  if (type && TYPE_TONE[type]) tones.equipment_type = toneOf(TYPE_TONE[type]);
  if (part.available === 0) tones.available = { color: ALERT_RED, bold: true };
  return {
    values: {
      part_no: part.part_no,
      part_name: sentenceCase(part.part_name),
      used_on: usedOn(part.used_on),
      equipment_type: type ? (TYPE_LABEL[type] ?? sentenceCase(type)) : "",
      in_store: part.in_store,
      reserved: part.reserved,
      available: part.available,
      on_order: part.on_order,
      minimum_stock: part.minimum_stock,
      status: below ? BELOW : OK,
    },
    tones,
  };
}

type Typed = { part: PartRow; type: string | null };

function addSummary(workbook: ExcelJS.Workbook, data: DataSheet, parts: Typed[], meta: ExportMeta): void {
  const sheet = workbook.addWorksheet("Summary", { views: [{ showGridLines: false }] });
  writeTitles(sheet, "Work Flow - Spare Parts Summary", meta.details);
  sheet.getColumn(1).width = 22;
  for (let column = 2; column <= 7; column += 1) sheet.getColumn(column).width = 19;

  const ref = (key: string) => `'Spare Parts'!$${data.letter(key)}$${data.first}:$${data.letter(key)}$${data.last}`;
  const typeRange = ref("equipment_type");
  const statusRange = ref("status");

  // Below minimum per Equipment Type
  writeHeading(sheet, "A4", "Parts below minimum by Equipment Type");
  const header = sheet.getRow(5);
  header.height = 22;
  ["Equipment Type", "Parts", "Below minimum"].forEach((text, index) => {
    const cell = header.getCell(index + 1);
    cell.value = text;
    styleHeader(cell);
  });
  TYPE_ORDER.forEach((type, index) => {
    const row = 6 + index;
    sheet.getRow(row).height = 18;
    const name = sheet.getCell(`A${row}`);
    name.value = TYPE_LABEL[type];
    styleCell(name, { tone: toneOf(TYPE_TONE[type]) });
    const mine = parts.filter((entry) => entry.type === type);
    const count = sheet.getCell(`B${row}`);
    count.value = { formula: `COUNTIFS(${typeRange},$A${row})`, result: mine.length };
    styleCell(count, { align: "center", numFmt: "0" });
    const below = sheet.getCell(`C${row}`);
    below.value = {
      formula: `COUNTIFS(${typeRange},$A${row},${statusRange},"${BELOW}")`,
      result: mine.filter((entry) => isBelowMinimum(entry.part)).length,
    };
    styleCell(below, { align: "center", numFmt: "0", bold: true });
  });
  const totalRow = 6 + TYPE_ORDER.length;
  sheet.getRow(totalRow).height = 18;
  const totalLabel = sheet.getCell(`A${totalRow}`);
  totalLabel.value = "Total";
  styleCell(totalLabel, { bold: true });
  const known = parts.filter((entry) => entry.type && TYPE_LABEL[entry.type]);
  [
    { letter: "B", result: known.length },
    { letter: "C", result: known.filter((entry) => isBelowMinimum(entry.part)).length },
  ].forEach(({ letter, result }) => {
    const cell = sheet.getCell(`${letter}${totalRow}`);
    cell.value = { formula: `SUM(${letter}6:${letter}${totalRow - 1})`, result };
    styleCell(cell, { align: "center", numFmt: "0", bold: true });
  });
  writeNote(sheet, `A${totalRow + 1}`, "A part is counted under the equipment type of the first equipment in its Used on list.");

  // Stock totals
  const totalsTop = totalRow + 3;
  writeHeading(sheet, `A${totalsTop}`, "Stock totals");
  const totalsHeader = sheet.getRow(totalsTop + 1);
  totalsHeader.height = 22;
  ["Measure", "Total"].forEach((text, index) => {
    const cell = totalsHeader.getCell(index + 1);
    cell.value = text;
    styleHeader(cell);
  });
  [
    { label: "In store", key: "in_store" as const },
    { label: "Reserved", key: "reserved" as const },
    { label: "Available", key: "available" as const },
  ].forEach(({ label, key }, index) => {
    const row = totalsTop + 2 + index;
    sheet.getRow(row).height = 18;
    const name = sheet.getCell(`A${row}`);
    name.value = label;
    styleCell(name);
    const cell = sheet.getCell(`B${row}`);
    cell.value = {
      formula: `SUM(${ref(key)})`,
      result: parts.reduce((sum, entry) => sum + entry.part[key], 0),
    };
    styleCell(cell, { align: "center", numFmt: "0", bold: true });
  });

  writeLegend(sheet, totalsTop + 6, [
    TYPE_LEGEND,
    {
      label: "Status",
      items: [
        { text: BELOW, fill: BELOW_MINIMUM_TONE.fill, color: BELOW_MINIMUM_TONE.text, bold: true },
        { text: OK, fill: STOCK_OK_TONE.fill, color: STOCK_OK_TONE.text },
      ],
    },
  ]);
  setupPrint(sheet);
}

/** The parts in the order given, as an .xlsx file: sheet "Spare Parts" and sheet "Summary". */
export async function partsWorkbook(
  parts: PartRow[],
  typeOf: TypeOfEquipment,
  meta: ExportMeta,
): Promise<Buffer> {
  const typed: Typed[] = parts.map((part) => ({ part, type: partType(part.used_on, typeOf) }));
  const workbook = newWorkbook();
  const data = addDataSheet(workbook, {
    name: "Spare Parts",
    title: "Work Flow - Spare Parts",
    meta,
    columns: COLUMNS,
    rows: typed.map((entry) => toRow(entry.part, entry.type)),
  });
  addSummary(workbook, data, typed, meta);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
