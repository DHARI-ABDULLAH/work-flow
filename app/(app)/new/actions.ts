"use server";

import { getRole } from "@/lib/session";
import { getSupabase } from "@/lib/supabase";

export type RaiseResult = { ok: true; requestNo: string } | { ok: false; message: string };

type RaiseInput = {
  tagNo: string;
  description: string;
  workType: "CORRECTIVE" | "PREVENTIVE" | "INSPECTION";
  stopped: "YES" | "NO";
};

const WORK_TYPES = ["CORRECTIVE", "PREVENTIVE", "INSPECTION"];

/**
 * Raises a new request. Only the Operator can, and the database checks that
 * again. The database generates the request number.
 */
export async function raiseRequest(input: RaiseInput): Promise<RaiseResult> {
  const role = await getRole();
  if (!role) return { ok: false, message: "You are signed out. Sign in again." };
  if (role.id !== "operator") return { ok: false, message: "Only the Operator can raise a request." };

  const tagNo = String(input.tagNo ?? "").trim().toUpperCase();
  const description = String(input.description ?? "").trim();
  if (!tagNo) return { ok: false, message: "Choose a tag from the equipment list." };
  if (!description) return { ok: false, message: "Enter what was seen." };
  if (description.length > 120) return { ok: false, message: "Keep what was seen under 120 characters." };
  if (!WORK_TYPES.includes(input.workType)) return { ok: false, message: "Choose the work type." };
  if (input.stopped !== "YES" && input.stopped !== "NO") {
    return { ok: false, message: "Choose whether the equipment is stopped." };
  }

  const supabase = await getSupabase();
  if (!supabase.ok) return { ok: false, message: `Database not connected. ${supabase.problem}` };

  try {
    const { data, error } = await supabase.client.rpc("raise_request", {
      p_role: "Operator",
      p_tag_no: tagNo,
      p_work_description: description,
      p_work_type: input.workType,
      p_equipment_stopped: input.stopped,
    });
    if (!error && typeof data === "string" && /^SR-\d{4}$/.test(data)) {
      return { ok: true, requestNo: data };
    }
    if (error?.code === "P0001" && error.message) return { ok: false, message: error.message };
    console.error("Work Flow: raising a request failed:", error?.code, error?.message);
    if (error?.code === "PGRST202" || /could not find the function/i.test(error?.message ?? "")) {
      return {
        ok: false,
        message:
          "The database is not ready for new requests yet. Run supabase/schema.sql, then supabase/seed.sql, in the Supabase SQL Editor.",
      };
    }
    return { ok: false, message: "The request could not be saved. Try again." };
  } catch (error) {
    console.error("Work Flow: raising a request threw:", error instanceof Error ? error.name : "Error");
    return { ok: false, message: "The database could not be reached. Try again." };
  }
}
