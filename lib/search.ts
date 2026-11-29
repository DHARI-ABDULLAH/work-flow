import { requestNumber } from "./format";
import type { WorkItem } from "./work";

/** One searchable thing (a request, a part, an equipment) with the texts the search looks at. */
export type Indexed<T> = {
  item: T;
  /** Each searchable text, lower case. */
  fields: string[];
  /** The same texts with only letters and digits, so "p204" finds "P-204". */
  compact: string[];
};

/** What the search of My work looks at: request number, tag, unit, equipment name, description. */
export type SearchEntry = Indexed<WorkItem>;

const compact = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** "sr-42", "SR42" and "sr-0042" name the same request: the digits are compared as a number. */
const requestTerm = (term: string): number | null => {
  const match = /^sr-?(\d{1,4})$/.exec(term);
  return match ? Number(match[1]) : null;
};

/** True when this text is the number of that request ("sr-0042" and 42). */
const isRequestNo = (text: string, number: number) => /^sr-\d{4}$/.test(text) && Number(text.slice(3)) === number;

/** The words typed in the search box. Empty when nothing useful was typed. */
export function searchTerms(query: string): string[] {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

export function indexItem<T>(item: T, texts: (string | null | undefined)[]): Indexed<T> {
  return {
    item,
    fields: texts.map((text) => (text ?? "").toLowerCase()),
    compact: texts.map((text) => compact(text ?? "")),
  };
}

export function buildSearchIndex(items: WorkItem[]): SearchEntry[] {
  return items.map((item) =>
    indexItem(item, [item.request_no, item.tag_no, item.unit, item.equipment, item.work_description]),
  );
}

/**
 * Every typed word must be found somewhere in the item. Not case sensitive.
 * "42", "042", "0042", "sr-0042" and "SR0042" all find SR-0042; "p-204 seal" finds the seal
 * requests on P-204.
 */
export function matchesSearch(entry: Pick<Indexed<unknown>, "fields" | "compact">, terms: string[]): boolean {
  return terms.every((term) => {
    if (entry.fields.some((field) => field.includes(term))) return true;
    const number = requestTerm(term);
    if (number !== null && entry.fields.some((field) => isRequestNo(field, number))) return true;
    const squeezed = compact(term);
    return squeezed !== "" && entry.compact.some((field) => field.includes(squeezed));
  });
}

/** True when at least one typed word is found in this text. */
export function matchesAnyTerm(text: string | null | undefined, terms: string[]): boolean {
  const lower = (text ?? "").toLowerCase();
  const squeezed = compact(lower);
  return terms.some((term) => {
    if (lower.includes(term)) return true;
    const number = requestTerm(term);
    if (number !== null && isRequestNo(lower, number)) return true;
    const small = compact(term);
    return small !== "" && squeezed.includes(small);
  });
}

/** True when the search is exactly this request's number ("42", "042", "0042", "SR-0042"). */
export function isExactRequestNumber(item: WorkItem, terms: string[]): boolean {
  if (terms.length !== 1) return false;
  const match = /^(?:s?r)?-?(\d+)$/.exec(terms[0]);
  return match !== null && Number(match[1]) === requestNumber(item.request_no);
}

/** True when the search is exactly this spare part's code ("17", "s17", "S-17"). */
export function isExactPartCode(partNo: string, terms: string[]): boolean {
  if (terms.length !== 1) return false;
  const match = /^s?-?(\d+)$/.exec(terms[0]);
  return match !== null && Number(match[1]) === Number(partNo.replace(/\D/g, ""));
}
