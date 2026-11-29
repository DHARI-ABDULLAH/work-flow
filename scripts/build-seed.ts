/**
 * Builds supabase/seed.sql from data/Work_Flow_Requests.xlsx.
 *
 *   npm run seed
 *
 * The Summary sheet is formulas only and is not imported. Priority and
 * Available are formulas in the sheet too: the database calculates them.
 */
import ExcelJS from "exceljs";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { buildHistory } from "./seed-history";

const SOURCE = path.join("data", "Work_Flow_Requests.xlsx");
const TARGET = path.join("supabase", "seed.sql");

type Cell = string | number | Date | null;
type Row = Record<string, Cell>;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function cellValue(value: ExcelJS.CellValue): Cell {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) return value;
  if (typeof value === "string" || typeof value === "number") return value;
  if (typeof value === "boolean") return value ? "YES" : "NO";
  if (typeof value === "object") {
    // Formula cells are calculated by the app, not imported.
    if ("formula" in value || "sharedFormula" in value) return null;
    if ("richText" in value) return value.richText.map((part) => part.text).join("");
    if ("text" in value) return String(value.text);
  }
  return null;
}

function readSheet(workbook: ExcelJS.Workbook, name: string): Row[] {
  const sheet = workbook.getWorksheet(name);
  if (!sheet) throw new Error(`Sheet "${name}" not found in ${SOURCE}`);
  const headers: string[] = [];
  sheet.getRow(1).eachCell({ includeEmpty: true }, (cell, col) => {
    headers[col] = String(cellValue(cell.value) ?? "");
  });
  const rows: Row[] = [];
  for (let r = 2; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    if (cellValue(row.getCell(1).value) === null) continue;
    const record: Row = {};
    headers.forEach((header, col) => {
      if (header) record[header] = cellValue(row.getCell(col).value);
    });
    rows.push(record);
  }
  return rows;
}

function text(value: Cell): string | null {
  if (value === null) return null;
  return String(value).trim() || null;
}

function isoDate(value: Cell): string | null {
  if (value === null) return null;
  if (!(value instanceof Date)) throw new Error(`Expected a date, got "${value}"`);
  return value.toISOString().slice(0, 10);
}

function sql(value: string | number | null): string {
  if (value === null) return "null";
  if (typeof value === "number") return String(value);
  return `'${value.replace(/'/g, "''")}'`;
}

function insert(table: string, columns: string[], rows: (string | number | null)[][]): string {
  const values = rows.map((row) => `    (${row.map(sql).join(", ")})`).join(",\n");
  return `  insert into public.${table}\n    (${columns.join(", ")})\n  values\n${values};\n`;
}

/** "PART ORDERED FROM SUPPLIER - EXPECTED 30-Nov" -> first 30-Nov on or after the request date. */
function expectedDate(remarks: string | null, requestDate: string): string | null {
  const match = remarks?.match(/EXPECTED (\d{1,2})-([A-Za-z]{3})/);
  if (!match) return null;
  const month = MONTHS.findIndex((m) => m.toLowerCase() === match[2].toLowerCase());
  if (month < 0) return null;
  const day = Number(match[1]);
  let year = Number(requestDate.slice(0, 4));
  const candidate = () => new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
  if (candidate() < requestDate) year += 1;
  return candidate();
}

async function main() {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(SOURCE);

  // --- Equipment -----------------------------------------------------------
  const equipmentRows = readSheet(workbook, "Equipment");
  const mainUnits = new Map<string, { tag: string; equipment: string }>();
  for (const row of equipmentRows) {
    if (text(row["Running Status"])) {
      mainUnits.set(text(row["Main Equipment"])!, {
        tag: text(row["Equipment ID / Tag No"])!,
        equipment: text(row["Description"])!,
      });
    }
  }
  const equipment = equipmentRows.map((row) => {
    const tag = text(row["Equipment ID / Tag No"])!;
    const mainEquipment = text(row["Main Equipment"])!;
    const main = mainUnits.get(mainEquipment);
    if (!main) throw new Error(`Equipment ${tag}: main unit "${mainEquipment}" not found`);
    return {
      tag,
      equipment: main.equipment,
      unit: main.tag,
      values: [
        tag,
        text(row["Description"]),
        mainEquipment,
        main.equipment,
        main.tag,
        text(row["Equipment Type"]),
        text(row["Running Status"]),
        row["Service Every (Months)"] as number | null,
        isoDate(row["Last Service"]),
        isoDate(row["Next Service"]),
      ],
    };
  });
  // Main units first, so the unit reference always points to an existing row.
  equipment.sort((a, b) => Number(b.tag === b.unit) - Number(a.tag === a.unit));
  const byTag = new Map(equipment.map((e) => [e.tag, e]));

  // --- Spare parts ---------------------------------------------------------
  const partRows = readSheet(workbook, "Spare Parts");
  const partNos = new Set(partRows.map((row) => text(row["Part No"])!));
  const parts = partRows.map((row) => [
    text(row["Part No"]),
    text(row["Part Name"]),
    text(row["Used On"]),
    Number(row["In Store"] ?? 0),
    Number(row["Reserved"] ?? 0),
    Number(row["On Order"] ?? 0),
    Number(row["Minimum Stock"] ?? 0),
  ]);

  // --- Requests ------------------------------------------------------------
  const requestRows = readSheet(workbook, "Requests");
  const problems: string[] = [];
  const requests = requestRows.map((row) => {
    const no = text(row["Request No"])!;
    const requestDate = isoDate(row["Request Date"])!;
    const tag = text(row["Equipment ID / Tag No"])!;
    const unit = text(row["Unit"])!;
    const equipmentName = text(row["Equipment"])!;
    const sparePart = row["Spare Part"] === null ? null : String(row["Spare Part"]);
    const partStatus = text(row["Part Status"]);
    const status = text(row["Status"])!;
    const remarks = text(row["Remarks"]);

    const tagRow = byTag.get(tag);
    if (!tagRow) problems.push(`${no}: tag ${tag} is not in the Equipment sheet`);
    else if (tagRow.unit !== unit || tagRow.equipment !== equipmentName)
      problems.push(`${no}: tag ${tag} belongs to ${tagRow.equipment} ${tagRow.unit}, not ${equipmentName} ${unit}`);
    if (sparePart && !partNos.has(sparePart.split("  ")[0]))
      problems.push(`${no}: spare part "${sparePart}" is not in the Spare Parts sheet`);
    if (status === "Waiting Spare Part" && (!sparePart || !partStatus))
      problems.push(`${no}: Waiting Spare Part without a spare part or part status`);

    return [
      no,
      requestDate,
      text(row["Work Description"]),
      text(row["Equipment Type"]),
      equipmentName,
      unit,
      tag,
      text(row["Work Type"]),
      status,
      text(row["Action By"]),
      text(row["Equipment Stopped"]),
      sparePart,
      partStatus,
      row["Part Wait (Hours)"] as number | null,
      partStatus === "ORDERED FROM SUPPLIER" ? expectedDate(remarks, requestDate) : null,
      isoDate(row["Last Update"]),
      isoDate(row["Done Date"]),
      remarks,
    ];
  });
  if (problems.length) throw new Error(`Data problems in ${SOURCE}:\n  ${problems.join("\n  ")}`);

  // The steps each request went through to reach its current step (request data is not changed).
  const history = buildHistory(
    requests.map((row) => ({
      no: row[0] as string,
      requestDate: row[1] as string,
      status: row[8] as string,
      hasPart: row[11] !== null,
      partStatus: row[12] as string | null,
      waitHours: row[13] as number | null,
      lastUpdate: row[15] as string,
      remarks: row[17] as string | null,
    })),
  );

  // --- SQL -----------------------------------------------------------------
  const out = `-- Work Flow - demo seed data (demo data only, not real plant data)
--
-- GENERATED FILE: do not edit by hand. Built from ${SOURCE.replace(/\\/g, "/")}
-- with "npm run seed".
--
-- How to run: run supabase/schema.sql first, then paste this whole file into
-- the Supabase SQL Editor and press Run. It creates the function
-- public.reset_demo(), which restores the seed data, lets the app call it
-- (the "Reset demo" button), and calls it once.
--
-- ${requests.length} requests, ${equipment.length} equipment tags, ${parts.length} spare parts,
-- ${requests.length + history.length} history events.

create or replace function public.reset_demo()
returns void
language plpgsql
security definer
set search_path = public
as $seed$
begin
  truncate table public.ai_answers, public.events, public.requests,
                 public.spare_parts, public.equipment
    restart identity;

${insert(
  "equipment",
  ["tag_no", "description", "main_equipment", "equipment", "unit", "equipment_type",
   "running_status", "service_every_months", "last_service", "next_service"],
  equipment.map((e) => e.values),
)}
${insert(
  "spare_parts",
  ["part_no", "part_name", "used_on", "in_store", "reserved", "on_order", "minimum_stock"],
  parts,
)}
${insert(
  "requests",
  ["request_no", "request_date", "work_description", "equipment_type", "equipment", "unit",
   "tag_no", "work_type", "status", "action_by", "equipment_stopped", "spare_part",
   "part_status", "part_wait_hours", "expected_date", "last_update", "done_date", "remarks"],
  requests,
)}
  -- One "raised" event per existing request, at 00:00 UTC of its request date
  -- (a date with no time of day, whatever time zone the database uses).
  insert into public.events (request_no, at, role, action, note)
  select request_no, request_date::timestamp at time zone 'UTC', 'Operator', 'raised',
         'NEW REQUEST - WAITING MAINTENANCE'
  from public.requests
  order by request_date, request_no;

  -- The earlier steps of each request, up to where it is now: the same actions,
  -- roles and notes that perform_action() writes. Request data is not touched.
${insert(
  "events",
  ["request_no", "at", "role", "action", "note"],
  history.map((event) => [event.requestNo, event.at, event.role, event.action, event.note]),
)}end
$seed$;

-- The "Reset demo" button on the sign-in screen calls this function. It is
-- demo data only, so the app (the anon role) is allowed to run it.
revoke all on function public.reset_demo() from public, anon, authenticated;
grant execute on function public.reset_demo() to authenticated;

select public.reset_demo();
`;

  writeFileSync(TARGET, out);
  console.log(`${TARGET}: ${requests.length} requests, ${equipment.length} equipment tags, ${parts.length} spare parts`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
