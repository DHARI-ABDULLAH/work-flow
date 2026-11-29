"use server";

import { ACTION_IDS, ROLE_LABEL, type ActionId } from "@/lib/actions";
import { getRole } from "@/lib/session";
import { getSupabase } from "@/lib/supabase";

export type ActionResult = { ok: true } | { ok: false; message: string };

type ActionInput = {
  requestNo: string;
  action: ActionId;
  /** Reason, for cancel. */
  note?: string;
  /** yyyy-mm-dd, for a supplier order. */
  expectedDate?: string;
  /** Spare part number, when the inspection finds a part is needed. */
  partNo?: string;
};

/**
 * Runs one action button. The role comes from the sign-in cookie, never from
 * the browser, and the database checks the role and the step again.
 */
export async function performAction(input: ActionInput): Promise<ActionResult> {
  const role = await getRole();
  if (!role) return { ok: false, message: "You are signed out. Sign in again." };

  const requestNo = String(input.requestNo ?? "").trim().toUpperCase();
  if (!/^SR-\d{4}$/.test(requestNo)) return { ok: false, message: "This is not a request number." };
  if (!ACTION_IDS.includes(input.action)) return { ok: false, message: "Unknown action." };

  const note = input.note?.trim().slice(0, 300) || null;
  const partNo = input.partNo?.trim() || null;
  const expectedDate = input.expectedDate?.trim() || null;
  if (expectedDate && !/^\d{4}-\d{2}-\d{2}$/.test(expectedDate)) {
    return { ok: false, message: "Enter the expected date." };
  }
  if (partNo && !/^S-\d+$/.test(partNo)) return { ok: false, message: "Choose a spare part from the list." };

  const supabase = await getSupabase();
  if (!supabase.ok) return { ok: false, message: `Database not connected. ${supabase.problem}` };

  try {
    const { error } = await supabase.client.rpc("perform_action", {
      p_request_no: requestNo,
      p_role: ROLE_LABEL[role.id],
      p_action: input.action,
      p_note: note,
      p_expected_date: expectedDate,
      p_part_no: partNo,
    });
    if (!error) return { ok: true };

    // P0001 is a rule the database refused on purpose: its message is written for people.
    if (error.code === "P0001" && error.message) return { ok: false, message: error.message };
    console.error("Work Flow: action failed:", error.code, error.message);
    if (error.code === "PGRST202" || /could not find the function/i.test(error.message ?? "")) {
      return {
        ok: false,
        message:
          "The database is not ready for actions yet. Run supabase/schema.sql, then supabase/seed.sql, in the Supabase SQL Editor.",
      };
    }
    return { ok: false, message: "The action could not be saved. Try again." };
  } catch (error) {
    console.error("Work Flow: action threw:", error instanceof Error ? error.name : "Error");
    return { ok: false, message: "The database could not be reached. Try again." };
  }
}
