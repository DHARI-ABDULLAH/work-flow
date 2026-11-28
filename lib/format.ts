const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Abbreviations that stay in capitals when text is shown in sentence case. */
const KEEP_UPPER = new Set(["FCV", "LCV", "PCV", "MOV", "MCC", "AI"]);

/** "2026-11-26" or a timestamp -> "26-Nov-2026". */
export function formatDate(value: string | null | undefined): string {
  if (!value) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  return `${match[3]}-${MONTHS[Number(match[2]) - 1]}-${match[1]}`;
}

/**
 * "PUMP MECHANICAL SEAL LEAK - REPLACE SEAL" -> "Pump mechanical seal leak - replace seal".
 * Tag numbers, part numbers and dates (anything with a digit) are left as they are.
 */
export function sentenceCase(value: string | null | undefined): string {
  if (!value) return "";
  const words = value
    .trim()
    .split(/(\s+)/)
    .map((word) => {
      if (/\d/.test(word)) return word;
      if (KEEP_UPPER.has(word.replace(/[^A-Za-z]/g, "").toUpperCase())) return word.toUpperCase();
      return word.toLowerCase();
    })
    .join("");
  return words.replace(/[a-z]/i, (letter) => letter.toUpperCase());
}

/** "S-17  PUMP MECHANICAL SEAL" -> part number and part name. */
export function splitPart(value: string | null | undefined): { partNo: string; partName: string } | null {
  if (!value) return null;
  const [partNo, ...rest] = value.split(/\s{2,}/);
  return { partNo: partNo.trim(), partName: rest.join(" ").trim() };
}

/** "R-042" -> 42, for sorting. */
export function requestNumber(requestNo: string): number {
  return Number(requestNo.replace(/\D/g, "")) || 0;
}
