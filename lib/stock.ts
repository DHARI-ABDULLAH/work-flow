import { sentenceCase, splitPart } from "./format";
import { indexItem, type Indexed } from "./search";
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

export type StockFilter = "all" | "below" | "reserved" | "order";

export function matchesStockFilter(part: PartRow, filter: StockFilter): boolean {
  switch (filter) {
    case "below":
      return isBelowMinimum(part);
    case "reserved":
      return part.reserved > 0;
    case "order":
      return part.on_order > 0;
    default:
      return true;
  }
}

/** A part to search, with the open requests that hold it or wait for it. */
export type StockEntry = Indexed<PartRow> & { related: PartRequest[] };

/**
 * The search finds a part by its code and name, and also by the request number,
 * equipment, unit or tag of the requests that reserve it or wait for it.
 */
export function buildStockIndex(parts: PartRow[], requests: PartRequest[]): StockEntry[] {
  return parts.map((part) => {
    const { reserved, waiting } = requestsForPart(part.part_no, requests);
    const related = [...reserved, ...waiting];
    const entry = indexItem(part, [
      part.part_no,
      part.part_name,
      ...related.flatMap((request) => [request.request_no, request.tag_no, request.unit, request.equipment]),
    ]);
    return { ...entry, related };
  });
}
