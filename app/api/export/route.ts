import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { partsWorkbook, requestsWorkbook } from "@/lib/export";
import { formatDateTime, todayInKuwait } from "@/lib/format";
import { listEquipmentTypes, listParts, listRequestsForExport } from "@/lib/requests";
import { getRole } from "@/lib/session";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** More rows than the demo has by far. A longer list is not a list a person was looking at. */
const MAX_ROWS = 2000;

function fail(status: number, message: string) {
  return NextResponse.json({ ok: false, message }, { status });
}

/**
 * Excel export of what a person sees on My work or on Stock.
 *
 *   POST { kind: "requests", ids: ["SR-0042", ...], filters: "..." }   sheet "Requests"
 *   POST { kind: "parts",    ids: ["S-17", ...], filters: "..." }      sheet "Spare Parts" (Engineer and Store Keeper)
 *
 * The page sends only the numbers it shows, in the order it shows them. The rows
 * themselves are read here, under the signed-in session, so the file can never hold
 * more than the person is allowed to read. Nothing secret is in the browser.
 */
export async function POST(request: Request) {
  // No valid session, no file. (The proxy refuses it first; this check does not depend on the proxy.)
  if (!(await getUser())) return fail(401, "You are signed out. Sign in again.");
  const role = await getRole();
  if (!role) return fail(401, "Choose your role again.");

  let body: { kind?: unknown; ids?: unknown; filters?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    return fail(400, "The export could not be read.");
  }
  const ids = Array.isArray(body.ids) ? body.ids : null;
  if (
    !ids ||
    ids.length === 0 ||
    ids.length > MAX_ROWS ||
    !ids.every((id) => typeof id === "string" && /^[A-Za-z0-9-]{1,20}$/.test(id))
  ) {
    return fail(400, "There is nothing to export.");
  }
  const wanted = ids as string[];

  // What the person had chosen on screen, written under the title. Plain text, cut to a sensible length.
  const filters = (typeof body.filters === "string" ? body.filters : "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, 300);
  const meta = {
    details: `Exported ${formatDateTime(new Date().toISOString())} · ${role.name} · filters: ${filters || "none"}`,
  };

  let file: Buffer;
  let rows: number;
  let name: string;

  if (body.kind === "requests") {
    const result = await listRequestsForExport(role.id);
    if (!result.ok) return fail(502, result.title);
    const byNumber = new Map(result.data.map((row) => [row.request_no, row]));
    const found = wanted.flatMap((id) => byNumber.get(id) ?? []);
    if (found.length === 0) return fail(400, "There is nothing to export.");
    file = await requestsWorkbook(found, meta);
    rows = found.length;
    name = `WorkFlow_Requests_${todayInKuwait()}.xlsx`;
  } else if (body.kind === "parts") {
    if (role.id === "operator") return fail(403, "The Stock page is for the Store Keeper and the Engineer.");
    const [result, types] = await Promise.all([listParts(), listEquipmentTypes()]);
    if (!result.ok) return fail(502, result.title);
    if (!types.ok) return fail(502, types.title);
    const byCode = new Map(result.data.map((row) => [row.part_no, row]));
    const found = wanted.flatMap((id) => byCode.get(id) ?? []);
    if (found.length === 0) return fail(400, "There is nothing to export.");
    file = await partsWorkbook(found, types.data, meta);
    rows = found.length;
    name = `WorkFlow_Spare_Parts_${todayInKuwait()}.xlsx`;
  } else {
    return fail(400, "This export is not known.");
  }

  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": XLSX,
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
      "X-Row-Count": String(rows),
    },
  });
}
