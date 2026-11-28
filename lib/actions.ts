import type { RoleId } from "./roles";
import type { PartRow, RequestRow } from "./types";

export const ACTION_IDS = [
  "accept",
  "inspect",
  "receive_part",
  "start_repair",
  "complete_repair",
  "reserve",
  "not_in_stock",
  "order",
  "delivery_received",
  "send",
  "confirm",
  "cancel",
] as const;

export type ActionId = (typeof ACTION_IDS)[number];

export type ActionSpec = {
  id: ActionId;
  /** Text on the button. */
  label: string;
  /** What the person must enter before the action can be sent. */
  input?: "part" | "date" | "reason";
  /** A quiet action is offered as a plain link, not as the teal button. */
  quiet?: boolean;
};

/** Role name as stored in the events table and checked by the database. */
export const ROLE_LABEL: Record<RoleId, "Operator" | "Engineer" | "Store Keeper"> = {
  operator: "Operator",
  engineer: "Engineer",
  store_keeper: "Store Keeper",
};

/**
 * The one action this role can take on this request now, or null.
 * The database checks the same rules again in perform_action().
 */
export function actionFor(
  roleId: RoleId,
  request: Pick<RequestRow, "step">,
  part: Pick<PartRow, "available"> | null,
): ActionSpec | null {
  const step = request.step;

  if (roleId === "engineer") {
    if (step === "new") return { id: "accept", label: "Accept request" };
    if (step === "accepted") return { id: "inspect", label: "Record inspection", input: "part" };
    if (step === "sent") return { id: "receive_part", label: "Confirm part received at site" };
    if (step === "inspected" || step === "received_at_site") return { id: "start_repair", label: "Start repair" };
    if (step === "repairing") return { id: "complete_repair", label: "Record repair complete" };
    return null;
  }

  if (roleId === "store_keeper") {
    if (step === "part_requested") {
      // A part can only be reserved when one is available.
      return part && part.available > 0
        ? { id: "reserve", label: "Reserve stock" }
        : { id: "not_in_stock", label: "Mark not in stock" };
    }
    if (step === "not_in_stock") return { id: "order", label: "Order from supplier", input: "date" };
    if (step === "ordered") return { id: "delivery_received", label: "Supplier delivery received" };
    if (step === "ready_at_store") return { id: "send", label: "Mark as sent" };
    return null;
  }

  if (step === "repair_complete") return { id: "confirm", label: "Confirm back in service" };
  if (step === "new" || step === "accepted" || step === "inspected") {
    return { id: "cancel", label: "Cancel request", input: "reason", quiet: true };
  }
  return null;
}
