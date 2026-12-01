import type { SupabaseClient } from "@supabase/supabase-js";
import type { RoleId } from "./roles";
import { errorDetail, explainQueryError, getSupabase } from "./supabase";
import { ROLE_LABEL } from "./actions";
import type { Advice, SavedAdvice } from "./advisor/types";
import { readSavedAdvice } from "./advisor/validate";
import type { HistoryItem } from "./equipment";
import type { PartRequest } from "./stock";
import type { EquipmentRow, EventRow, ExportRequest, PartRow, RequestRow, Result } from "./types";
import type { WorkItem } from "./work";

const WORK_COLUMNS =
  "request_no, work_description, equipment, unit, tag_no, status, action_by, equipment_stopped, spare_part, part_status, remarks, priority, step, last_update, done_date";

/** Runs a read and turns any failure into a message. Never throws. */
async function read<T>(
  what: string,
  query: (client: SupabaseClient) => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<Result<T>> {
  const supabase = await getSupabase();
  if (!supabase.ok) return { ok: false, title: "Database not connected.", detail: supabase.problem };
  try {
    const { data, error } = await query(supabase.client);
    if (error) {
      console.error(`Work Flow: reading ${what} failed:`, errorDetail(error));
      return { ok: false, title: explainQueryError(error), detail: errorDetail(error) };
    }
    return { ok: true, data: data as T };
  } catch (error) {
    const name = error instanceof Error ? error.name : "Error";
    console.error(`Work Flow: reading ${what} threw:`, name);
    return { ok: false, title: explainQueryError(error), detail: name };
  }
}

/**
 * Requests for My work. Everyone can read every request, but a request with
 * no spare part never appears in the Store Keeper's list.
 */
export function listRequests(roleId: RoleId): Promise<Result<WorkItem[]>> {
  return read<WorkItem[]>("requests", (client) => {
    const query = client.from("requests_with_priority").select(WORK_COLUMNS);
    return roleId === "store_keeper" ? query.not("spare_part", "is", null) : query;
  });
}

const EXPORT_COLUMNS =
  "request_no, request_date, work_description, equipment_type, equipment, unit, tag_no, work_type, priority, status, action_by, equipment_stopped, spare_part, part_status, part_wait_hours, last_update, done_date";

/** Every request the role can see, with the columns of the Excel export. */
export function listRequestsForExport(roleId: RoleId): Promise<Result<ExportRequest[]>> {
  return read<ExportRequest[]>("requests for export", (client) => {
    const query = client.from("requests_with_priority").select(EXPORT_COLUMNS);
    return roleId === "store_keeper" ? query.not("spare_part", "is", null) : query;
  });
}

/** The type (Crude, Gas, ...) of every equipment name, for the Excel export of spare parts. */
export async function listEquipmentTypes(): Promise<Result<Map<string, string>>> {
  const result = await read<{ equipment: string; equipment_type: string }[]>("equipment types", (client) =>
    client.from("equipment").select("equipment, equipment_type"),
  );
  if (!result.ok) return result;
  return { ok: true, data: new Map(result.data.map((row) => [row.equipment.toUpperCase(), row.equipment_type])) };
}

/** One request, or null when the number does not exist. */
export function getRequest(requestNo: string): Promise<Result<RequestRow | null>> {
  return read<RequestRow | null>(`request ${requestNo}`, (client) =>
    client.from("requests_with_priority").select("*").eq("request_no", requestNo).maybeSingle(),
  );
}

/** The history of one request, oldest first. */
export function listEvents(requestNo: string): Promise<Result<EventRow[]>> {
  return read<EventRow[]>(`events of ${requestNo}`, (client) =>
    client
      .from("events")
      .select("id, request_no, at, role, action, note")
      .eq("request_no", requestNo)
      .order("at", { ascending: true })
      .order("id", { ascending: true }),
  );
}

const PART_COLUMNS = "part_no, part_name, used_on, in_store, reserved, available, on_order, minimum_stock";
const PART_REQUEST_COLUMNS = `${WORK_COLUMNS}, expected_date`;

/** The stock list: in store, reserved, available, on order, minimum. */
export function listParts(): Promise<Result<PartRow[]>> {
  return read<PartRow[]>("spare parts", (client) =>
    client.from("spare_parts").select(PART_COLUMNS).order("part_no", { ascending: true }),
  );
}

/** One spare part, or null when the number does not exist. */
export function getPart(partNo: string): Promise<Result<PartRow | null>> {
  return read<PartRow | null>(`spare part ${partNo}`, (client) =>
    client.from("spare_parts").select(PART_COLUMNS).eq("part_no", partNo).maybeSingle(),
  );
}

/**
 * Every request that has a spare part. The part page picks out the ones that
 * hold, or wait for, one part.
 */
export function listPartRequests(): Promise<Result<PartRequest[]>> {
  return read<PartRequest[]>("requests with a spare part", (client) =>
    client.from("requests_with_priority").select(PART_REQUEST_COLUMNS).not("spare_part", "is", null),
  );
}

/** Every tag: the main units and their accessories. */
export function listEquipment(): Promise<Result<EquipmentRow[]>> {
  return read<EquipmentRow[]>("equipment", (client) =>
    client
      .from("equipment")
      .select(
        "tag_no, description, main_equipment, equipment, unit, running_status, service_every_months, last_service, next_service",
      )
      .order("tag_no", { ascending: true }),
  );
}

const HISTORY_COLUMNS = `${WORK_COLUMNS}, request_date, work_type`;

/** Every request on one unit and on its accessories, newest first. */
export function listUnitRequests(unit: string): Promise<Result<HistoryItem[]>> {
  return read<HistoryItem[]>(`requests of ${unit}`, (client) =>
    client
      .from("requests_with_priority")
      .select(HISTORY_COLUMNS)
      .eq("unit", unit)
      .order("request_date", { ascending: false })
      .order("request_no", { ascending: false }),
  );
}

/**
 * The newest saved AI answer for a role, and for one unit when `unit` is given
 * (the role-level answer when it is null). Null when nothing is saved yet.
 */
export async function getSavedAdvice(roleId: RoleId, unit: string | null): Promise<Result<SavedAdvice | null>> {
  const result = await read<{ id: number; created_at: string; answer: unknown }[]>("saved AI advice", (client) => {
    const query = client.from("ai_answers").select("id, created_at, answer").eq("role", ROLE_LABEL[roleId]);
    return (unit ? query.eq("tag_no", unit) : query.is("tag_no", null))
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(1);
  });
  if (!result.ok) return result;
  const row = result.data[0];
  const answer: Advice | null = row ? readSavedAdvice(row.answer) : null;
  return { ok: true, data: row && answer ? { id: row.id, created_at: row.created_at, answer } : null };
}
