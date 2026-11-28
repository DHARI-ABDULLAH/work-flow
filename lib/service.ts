/** Dates here are calendar dates as yyyy-mm-dd, already in Kuwait time. */

function parse(value: string): [number, number, number] {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return [year, month, day];
}

/** Whole days from one date to another (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = parse(from);
  const [ty, tm, td] = parse(to);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/** "2026-05-06" + 6 months = "2026-11-06". A day that does not exist in the new month moves to its last day. */
export function addMonths(date: string, months: number): string {
  const [year, month, day] = parse(date);
  const target = month - 1 + months;
  const targetYear = year + Math.floor(target / 12);
  const targetMonth = ((target % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const result = new Date(Date.UTC(targetYear, targetMonth, Math.min(day, lastDay)));
  return result.toISOString().slice(0, 10);
}

export type ServiceStatus = {
  last: string | null;
  intervalMonths: number | null;
  /** Last service plus the interval. Null when there is no last service. */
  next: string | null;
  /** Days past the next service date, or null when it is not past. */
  overdueDays: number | null;
  /** No service is recorded in the 12 months of history. */
  noService: boolean;
  /** No service in 12 months and an interval of 12 months or less: a service is already due. */
  dueNow: boolean;
};

/**
 * The next service is always the last service plus the service interval. The
 * "Next Service" column of the Equipment sheet is typed in by hand and is not
 * used, because it does not always follow that rule.
 */
export function serviceStatus(
  unit: { last_service: string | null; service_every_months: number | null },
  today: string,
): ServiceStatus {
  const interval = unit.service_every_months;
  if (!unit.last_service) {
    return {
      last: null,
      intervalMonths: interval,
      next: null,
      overdueDays: null,
      noService: true,
      dueNow: interval !== null && interval <= 12,
    };
  }
  const next = interval ? addMonths(unit.last_service, interval) : null;
  const days = next ? daysBetween(next, today) : 0;
  return {
    last: unit.last_service,
    intervalMonths: interval,
    next,
    overdueDays: next && days > 0 ? days : null,
    noService: false,
    dueNow: false,
  };
}
