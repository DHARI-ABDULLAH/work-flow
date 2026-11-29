const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Abbreviations that stay in capitals when text is shown in sentence case. */
const KEEP_UPPER = new Set(["FCV", "LCV", "PCV", "MOV", "MCC", "AI"]);

/** Every date and time in the app is shown in Kuwait time, not UTC. */
export const TIME_ZONE = "Asia/Kuwait";

const KUWAIT_PARTS = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function kuwaitParts(date: Date): Record<string, string> {
  return Object.fromEntries(KUWAIT_PARTS.formatToParts(date).map((part) => [part.type, part.value]));
}

/** Today's date in Kuwait as yyyy-mm-dd. */
export function todayInKuwait(): string {
  const p = kuwaitParts(new Date());
  return `${p.year}-${p.month}-${p.day}`;
}

/** A moment in time -> "28-Nov-2026 15:32" in Kuwait time. */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const p = kuwaitParts(date);
  return `${p.day}-${MONTHS[Number(p.month) - 1]}-${p.year} ${p.hour}:${p.minute}`;
}

/** A calendar date ("2026-11-26", already a Kuwait date) -> "26-Nov-2026". */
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

/** "SR-0042" -> 42, for sorting. */
export function requestNumber(requestNo: string): number {
  return Number(requestNo.replace(/\D/g, "")) || 0;
}
