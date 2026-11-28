import type { SupabaseClient } from "@supabase/supabase-js";
import { errorDetail, explainQueryError } from "../supabase";
import type { EquipmentRow, PartRow } from "../types";
import type { AdvisorInput, AdvisorRequest } from "./types";

const REQUEST_COLUMNS =
  "request_no, request_date, work_description, equipment, unit, tag_no, work_type, status, action_by, equipment_stopped, spare_part, part_status, part_wait_hours, expected_date, done_date";

/** Reads the three tables the numbers are calculated from. Never throws. */
export async function loadAdvisorInput(
  client: SupabaseClient,
  today: string,
): Promise<{ ok: true; input: AdvisorInput } | { ok: false; message: string }> {
  try {
    const [equipment, requests, parts] = await Promise.all([
      client
        .from("equipment")
        .select("tag_no, description, main_equipment, equipment, unit, running_status, service_every_months, last_service, next_service")
        .order("tag_no"),
      client.from("requests").select(REQUEST_COLUMNS).order("request_no"),
      client
        .from("spare_parts")
        .select("part_no, part_name, used_on, in_store, reserved, available, on_order, minimum_stock")
        .order("part_no"),
    ]);
    const failed = [equipment, requests, parts].find((result) => result.error);
    if (failed?.error) {
      console.error("Work Flow: advisor could not read the data:", errorDetail(failed.error));
      return { ok: false, message: explainQueryError(failed.error) };
    }
    return {
      ok: true,
      input: {
        today,
        equipment: equipment.data as EquipmentRow[],
        requests: requests.data as AdvisorRequest[],
        parts: parts.data as PartRow[],
      },
    };
  } catch (error) {
    console.error("Work Flow: advisor data read threw:", error instanceof Error ? error.name : "Error");
    return { ok: false, message: explainQueryError(error) };
  }
}
