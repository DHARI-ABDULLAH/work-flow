import { sentenceCase, splitPart } from "./format";
import type { PartRow, PartStatus } from "./types";
import { isOpen, type WorkItem } from "./work";

/** A request that has a spare part, with the supplier's expected date when it is ordered. */
export type PartRequest = WorkItem & { expected_date: string | null };

/**
 * Below minimum: fewer in store than the minimum stock. This is the same rule
 * as the Stock Status column of the Spare Parts sheet.
 */
export function isBelowMinimum(part: Pick<PartRow, "in_store" | "minimum_stock">): boolean {
  return part.in_store < part.minimum_stock;
}

/** Part statuses that mean the Store is still working to get the part. */
const WAITING: PartStatus[] = ["STORE CHECKING", "NOT IN STOCK", "ORDERED FROM SUPPLIER"];

export const WAITING_LABEL: Partial<Record<PartStatus, string>> = {
  "STORE CHECKING": "Store checking stock",
  "NOT IN STOCK": "Not in stock",
  "ORDERED FROM SUPPLIER": "Ordered from supplier",
};

/**
 * The open requests that hold this part (stock is reserved for them) and the
 * open requests still waiting for it. A part is only ever reserved against a
 * request, so these two lists are the whole story of the reserved stock.
 */
export function requestsForPart<T extends WorkItem>(
  partNo: string,
  requests: T[],
): { reserved: T[]; waiting: T[] } {
  const mine = requests.filter((request) => isOpen(request) && splitPart(request.spare_part)?.partNo === partNo);
  return {
    reserved: mine.filter((request) => request.part_status === "READY AT STORE"),
    waiting: mine.filter((request) => request.part_status !== null && WAITING.includes(request.part_status)),
  };
}

/** "DESALTER; GAS COMPRESSOR" -> "Desalter, gas compressor". */
export function usedOn(value: string | null | undefined): string {
  const names = (value ?? "")
    .split(";")
    .map((name) => name.trim())
    .filter(Boolean);
  return sentenceCase(names.join(", "));
}
