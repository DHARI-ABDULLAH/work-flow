import { COVER_LABEL, duplicateNumbers, groupEquipment, repeatFaults, type EquipmentGroup, type UnitInfo } from "../equipment";
import { formatDate, splitPart } from "../format";
import type { RoleId } from "../roles";
import { daysBetween, serviceStatus } from "../service";
import type { AdvisorInput, AdvisorRequest } from "./types";

/**
 * The numbers for the AI advisor. The code calculates every figure here; the AI
 * only explains and recommends. Dates are written dd-Mon-yyyy, as the app shows them.
 */
export type Facts = { facts: Record<string, unknown>; evidence: Set<string> };

const MONTH_DAYS = 30.4;
/** Part statuses where the Store has not yet reserved stock for the request. */
const NOT_RESERVED = ["STORE CHECKING", "NOT IN STOCK"];

const isOpen = (request: AdvisorRequest) => request.status !== "Done" && request.status !== "Cancelled";
const partNoOf = (request: AdvisorRequest) => splitPart(request.spare_part)?.partNo ?? null;
const date = (value: string | null | undefined) => (value ? formatDate(value) : null);
const round1 = (value: number) => Math.round(value * 10) / 10;
const unique = <T>(values: T[]) => [...new Set(values)];

// ---------------------------------------------------------------------------
// Repeats: the same corrective job on the same tag again, after the earlier one was Done.
// A request raised while the earlier one was still open is a duplicate and is not counted.
// ---------------------------------------------------------------------------

function repeatInfos(requests: AdvisorRequest[], today: string) {
  const byNo = new Map(requests.map((request) => [request.request_no, request]));
  return repeatFaults(requests).map((fault) => {
    const members = fault.requests.map((item) => byNo.get(item.request_no)!);
    const lastDate = fault.requests[fault.requests.length - 1].date;
    return {
      equipment: members[0].equipment,
      unit: members[0].unit,
      tag: fault.tag,
      job: fault.description,
      times: fault.requests.length,
      requests: fault.requests.map((item) => item.request_no),
      request_dates: fault.requests.map((item) => formatDate(item.date)),
      days_between_repeats: fault.gaps,
      average_days_between_repeats: fault.average,
      last_date: formatDate(lastDate),
      days_since_last: daysBetween(lastDate, today),
      parts_used: unique(members.map(partNoOf).filter((no): no is string => no !== null)),
      still_open: members.filter(isOpen).map((request) => request.request_no),
      duplicates_not_counted: fault.duplicates.map((item) => `${item.request_no} duplicate of ${item.of}`),
    };
  });
}
type RepeatInfo = ReturnType<typeof repeatInfos>[number];

/** Shorter service interval, only when a fault repeats at least 3 times faster than the interval. */
function suggestInterval(currentMonths: number | null, repeats: RepeatInfo[]) {
  if (!currentMonths) return null;
  const faster = repeats
    .filter((repeat) => repeat.times >= 3 && repeat.average_days_between_repeats < currentMonths * MONTH_DAYS)
    .sort((a, b) => b.times - a.times || a.average_days_between_repeats - b.average_days_between_repeats);
  if (faster.length === 0) return null;
  const worst = faster[0];
  const months = Math.max(1, Math.round(worst.average_days_between_repeats / MONTH_DAYS));
  if (months >= currentMonths) return null;
  return {
    suggested_interval_months: months,
    based_on: {
      job: worst.job,
      tag: worst.tag,
      times: worst.times,
      average_days_between_repeats: worst.average_days_between_repeats,
      requests: worst.requests,
    },
  };
}

// ---------------------------------------------------------------------------
// Service: last service, interval, next service (last + interval), overdue.
// ---------------------------------------------------------------------------

function serviceFacts(unit: UnitInfo, repeats: RepeatInfo[], today: string) {
  const status = serviceStatus(unit, today);
  const own = repeats.filter((repeat) => repeat.unit === unit.tag_no);
  const suggestion = suggestInterval(status.intervalMonths, own);
  return {
    unit: unit.tag_no,
    equipment: unit.equipment,
    service_every_months: status.intervalMonths,
    last_service: date(status.last),
    next_service: date(status.next),
    overdue_days: status.overdueDays,
    no_service_in_last_12_months: status.noService,
    service_due_now_because_no_service_in_12_months: status.dueNow,
    suggested_interval_months: suggestion?.suggested_interval_months ?? null,
    a_monthly_service_is_not_realistic: suggestion !== null && suggestion.suggested_interval_months <= 1,
    suggested_interval_based_on: suggestion?.based_on ?? null,
  };
}

// ---------------------------------------------------------------------------
// Parts: stock against minimum, times requested, waits, how many to order.
// ---------------------------------------------------------------------------

function partFacts(input: AdvisorInput) {
  return input.parts.map((part) => {
    const mine = input.requests.filter((request) => partNoOf(request) === part.part_no && request.status !== "Cancelled");
    const waits = mine.filter((request) => (request.part_wait_hours ?? 0) > 0);
    const notReserved = mine.filter((request) => isOpen(request) && NOT_RESERVED.includes(request.part_status ?? ""));
    const ordered = mine.filter((request) => isOpen(request) && request.part_status === "ORDERED FROM SUPPLIER");
    const holding = mine.filter((request) => isOpen(request) && request.part_status === "READY AT STORE");
    const needed = notReserved.length + part.minimum_stock;
    const have = part.available + part.on_order;
    return {
      part_no: part.part_no,
      part_name: part.part_name,
      used_on: part.used_on,
      in_store: part.in_store,
      reserved: part.reserved,
      available: part.available,
      on_order: part.on_order,
      minimum_stock: part.minimum_stock,
      below_minimum: part.in_store < part.minimum_stock,
      times_requested: mine.length,
      times_waited_for_stock: waits.length,
      total_wait_hours: round1(waits.reduce((sum, request) => sum + (request.part_wait_hours ?? 0), 0)),
      longest_wait_hours: waits.length ? Math.max(...waits.map((request) => request.part_wait_hours ?? 0)) : 0,
      longest_wait_requests: [...waits]
        .sort((a, b) => (b.part_wait_hours ?? 0) - (a.part_wait_hours ?? 0))
        .slice(0, 3)
        .map((request) => ({ request_no: request.request_no, wait_hours: request.part_wait_hours })),
      requests_waiting_for_stock: notReserved.map((request) => request.request_no),
      requests_on_supplier_order: ordered.map((request) => ({
        request_no: request.request_no,
        expected_date: date(request.expected_date),
      })),
      requests_holding_reserved_stock: holding.map((request) => request.request_no),
      suggested_order_quantity: Math.max(0, needed - have),
    };
  });
}
type PartFact = ReturnType<typeof partFacts>[number];

/** A part used again and again on the same tag, and how long it lasted between failures. */
function qualityFlags(input: AdvisorInput, groups: EquipmentGroup[]) {
  const intervalOf = new Map(groups.flatMap((group) => group.units.map((unit) => [unit.tag_no, unit.service_every_months] as const)));
  const used = new Map<string, AdvisorRequest[]>();
  // A duplicate of an open request is the same job, not a second failure of the part.
  const duplicates = duplicateNumbers(input.requests);
  for (const request of input.requests) {
    const partNo = partNoOf(request);
    if (!partNo || request.work_type !== "CORRECTIVE" || request.status === "Cancelled") continue;
    if (duplicates.has(request.request_no)) continue;
    const key = `${partNo}\u0000${request.tag_no}`;
    used.set(key, [...(used.get(key) ?? []), request]);
  }
  const names = new Map(input.parts.map((part) => [part.part_no, part.part_name]));
  const flags = [];
  for (const [key, list] of used) {
    if (list.length < 3) continue;
    const sorted = [...list].sort((a, b) => a.request_date.localeCompare(b.request_date));
    const gaps = sorted.slice(1).map((request, index) => daysBetween(sorted[index].request_date, request.request_date));
    const average = Math.round(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length);
    const [partNo] = key.split("\u0000");
    const months = intervalOf.get(sorted[0].unit) ?? null;
    const intervalDays = months ? Math.round(months * MONTH_DAYS) : null;
    flags.push({
      part_no: partNo,
      part_name: names.get(partNo) ?? partNo,
      tag: sorted[0].tag_no,
      unit: sorted[0].unit,
      equipment: sorted[0].equipment,
      times_used: sorted.length,
      average_days_between_failures: average,
      unit_service_interval_days: intervalDays,
      fails_before_next_service: intervalDays !== null && average < intervalDays,
      requests: sorted.map((request) => request.request_no),
    });
  }
  return flags.sort((a, b) => b.times_used - a.times_used || a.average_days_between_failures - b.average_days_between_failures);
}

// ---------------------------------------------------------------------------
// Expected return of stopped equipment, from how long similar jobs took.
// ---------------------------------------------------------------------------

/** The value that 3 out of 4 of the numbers are at or below (nearest rank). */
function upperQuartile(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * 0.75) - 1)];
}

function plusDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

function expectedReturns(input: AdvisorInput, today: string, unitTag?: string) {
  const closed = input.requests.filter(
    (request) =>
      request.status === "Done" && request.done_date && request.equipment_stopped === "YES" && request.work_type === "CORRECTIVE",
  );
  const duration = (request: AdvisorRequest) => daysBetween(request.request_date, request.done_date as string);
  const allStopped = closed.map(duration);

  return input.requests
    .filter((request) => isOpen(request) && request.equipment_stopped === "YES" && (!unitTag || request.unit === unitTag))
    .map((request) => {
      const sameJob = closed.filter((past) => past.work_description === request.work_description).map(duration);
      const sameEquipment = closed.filter((past) => past.equipment === request.equipment).map(duration);
      const basis =
        sameJob.length >= 3 ? "same job" : sameEquipment.length >= 3 ? "same equipment" : allStopped.length >= 5 ? "all stopped equipment" : null;
      const sample = basis === "same job" ? sameJob : basis === "same equipment" ? sameEquipment : basis ? allStopped : [];
      const usually = sample.length ? upperQuartile(sample) : null;
      const longest = sample.length ? Math.max(...sample) : null;
      const usualDate = usually === null ? null : plusDays(request.request_date, usually);
      const latestDate = longest === null ? null : plusDays(request.request_date, longest);
      const usualStillAhead = usualDate !== null && usualDate >= today;

      // The later of the usual date and the supplier's date, both calculated here.
      const candidates = [usualStillAhead ? usualDate : null, request.expected_date].filter((value): value is string => !!value);
      const expected = candidates.length ? [...candidates].sort().at(-1)! : null;
      return {
        request_no: request.request_no,
        equipment: request.equipment,
        unit: request.unit,
        tag: request.tag_no,
        job: request.work_description,
        status: request.status,
        part_status: request.part_status,
        requested: formatDate(request.request_date),
        days_open: daysBetween(request.request_date, today),
        similar_closed_requests: basis ? `${sample.length} (${basis})` : null,
        usually_closed_within_days: usually,
        longest_days_to_close: longest,
        supplier_expected_date: date(request.expected_date),
        expected_return_date: date(expected),
        latest_return_date_seen_before: latestDate !== null && latestDate >= today ? formatDate(latestDate) : null,
        already_open_longer_than_usual: usually !== null && !usualStillAhead,
      };
    })
    .sort((a, b) => b.days_open - a.days_open);
}

// ---------------------------------------------------------------------------
// Equipment: units left, cover, the units that would take over.
// ---------------------------------------------------------------------------

function groupFacts(group: EquipmentGroup, input: AdvisorInput) {
  return {
    equipment: group.name,
    cover: COVER_LABEL[group.cover],
    units_left: group.unitsLeft,
    priority_from_units_left: group.priority,
    units: group.units.map((unit) => ({ unit: unit.tag_no, running_status: unit.running_status })),
    open_requests_with_equipment_stopped: input.requests
      .filter((request) => request.equipment === group.name && isOpen(request) && request.equipment_stopped === "YES")
      .map((request) => ({
        request_no: request.request_no,
        unit: request.unit,
        tag: request.tag_no,
        status: request.status,
        part_status: request.part_status,
      })),
  };
}

/** Units that would take over (running or standby), with what could go wrong on a change-over. */
function changeOverFacts(group: EquipmentGroup, input: AdvisorInput, repeats: RepeatInfo[], today: string) {
  const available = group.units.filter((unit) => unit.running_status !== "OUT OF SERVICE");
  return {
    equipment: group.name,
    cover: COVER_LABEL[group.cover],
    units_left: group.unitsLeft,
    out_of_service: group.down.map((unit) => unit.tag_no),
    units_that_would_take_over: available.map((unit) => {
      const service = serviceStatus(unit, today);
      return {
        unit: unit.tag_no,
        running_status: unit.running_status,
        service_overdue_days: service.overdueDays,
        no_service_in_last_12_months: service.noService,
        open_requests: input.requests.filter((request) => request.unit === unit.tag_no && isOpen(request)).map((request) => request.request_no),
        repeat_faults: repeats
          .filter((repeat) => repeat.unit === unit.tag_no)
          .slice(0, 2)
          .map((repeat) => ({ job: repeat.job, times: repeat.times, requests: repeat.requests.slice(-4) })),
      };
    }),
  };
}

function hasRisk(change: ReturnType<typeof changeOverFacts>): boolean {
  return change.units_that_would_take_over.some(
    (unit) =>
      (unit.service_overdue_days ?? 0) > 0 || unit.no_service_in_last_12_months || unit.open_requests.length > 0 || unit.repeat_faults.length > 0,
  );
}

const NOTES = {
  today_is: "Dates are written dd-Mon-yyyy. Every number below was calculated by the application; use them exactly as given.",
  next_service: "next_service = last_service + service_every_months. overdue_days is days past next_service.",
  repeats:
    "A repeat is the same corrective job on the same tag raised again after the earlier request was Done. A request raised while the earlier one was still open is a duplicate: it is not counted as a repeat (duplicates_not_counted). Cancelled requests are not counted.",
  suggested_interval_months:
    "Only present when a fault repeated 3 or more times, faster than the current interval. It is the average days between repeats converted to months.",
  suggested_order_quantity:
    "requests waiting for stock + minimum stock - (available + on order), never below 0.",
  expected_return_date:
    "The later of (request date + usually_closed_within_days, if that date is still ahead) and the supplier's expected date. null when it is not known. usually_closed_within_days means 3 of 4 similar closed requests were closed within that many days.",
};

function evidenceOf(facts: Record<string, unknown>): Set<string> {
  return new Set(JSON.stringify(facts).match(/SR-\d{4}/g) ?? []);
}

// ---------------------------------------------------------------------------
// The facts for each role, across all equipment.
// ---------------------------------------------------------------------------

export function buildRoleFacts(input: AdvisorInput, role: RoleId): Facts {
  const groups = groupEquipment(input.equipment);
  const repeats = repeatInfos(input.requests, input.today).sort(
    (a, b) => b.times - a.times || a.average_days_between_repeats - b.average_days_between_repeats,
  );
  const units = groups.flatMap((group) => group.units);
  let facts: Record<string, unknown>;

  if (role === "operator") {
    const changeOvers = groups
      .map((group) => changeOverFacts(group, input, repeats, input.today))
      .filter((change, index) => groups[index].cover !== "FULL" || hasRisk(change))
      .slice(0, 8);
    facts = {
      notes: [NOTES.today_is, NOTES.repeats, NOTES.expected_return_date],
      today: formatDate(input.today),
      equipment_with_no_standby: groups.filter((group) => group.cover === "NONE").map((group) => groupFacts(group, input)),
      equipment_with_a_spare_unit_down: groups.filter((group) => group.cover === "SPARE_DOWN").map((group) => groupFacts(group, input)),
      equipment_that_keeps_failing: repeats.filter((repeat) => repeat.times >= 3).slice(0, 8),
      expected_return_of_stopped_equipment: expectedReturns(input, input.today).slice(0, 10),
      change_over_cautions: changeOvers,
    };
  } else if (role === "engineer") {
    const serviceRows = units
      .map((unit) => serviceFacts(unit, repeats, input.today))
      .filter(
        (row) =>
          row.suggested_interval_months !== null ||
          (row.overdue_days ?? 0) > 0 ||
          row.no_service_in_last_12_months,
      )
      .sort(
        (a, b) =>
          Number(b.suggested_interval_months !== null) - Number(a.suggested_interval_months !== null) ||
          (b.overdue_days ?? 0) - (a.overdue_days ?? 0),
      )
      .slice(0, 10);
    const describe = new Map(input.equipment.map((row) => [row.tag_no, row.description]));
    facts = {
      notes: [NOTES.today_is, NOTES.next_service, NOTES.repeats, NOTES.suggested_interval_months],
      today: formatDate(input.today),
      maintenance_plan_and_service_interval: serviceRows,
      parts_failing_early: qualityFlags(input, groups).filter((flag) => flag.fails_before_next_service).slice(0, 6),
      repeat_faults_to_find_the_cause_of: repeats
        .filter((repeat) => repeat.times >= 2)
        .slice(0, 8)
        .map((repeat) => ({ ...repeat, tag_description: describe.get(repeat.tag) ?? null })),
    };
  } else {
    const parts = partFacts(input);
    const short = (part: PartFact) => ({
      part_no: part.part_no,
      part_name: part.part_name,
      in_store: part.in_store,
      minimum_stock: part.minimum_stock,
      shortfall_below_minimum: part.minimum_stock - part.in_store,
      times_requested: part.times_requested,
    });
    facts = {
      notes: [NOTES.today_is, NOTES.suggested_order_quantity],
      today: formatDate(input.today),
      order_now: parts
        .filter((part) => part.suggested_order_quantity > 0)
        .sort(
          (a, b) =>
            b.requests_waiting_for_stock.length - a.requests_waiting_for_stock.length ||
            b.suggested_order_quantity - a.suggested_order_quantity,
        )
        .slice(0, 8),
      parts_below_minimum: parts.filter((part) => part.below_minimum).map(short),
      parts_whose_shortage_caused_the_longest_waits: parts
        .filter((part) => part.total_wait_hours > 0)
        .sort((a, b) => b.total_wait_hours - a.total_wait_hours)
        .slice(0, 5),
      review_part_quality: qualityFlags(input, groups).filter((flag) => flag.fails_before_next_service).slice(0, 5),
    };
  }
  return { facts, evidence: evidenceOf(facts) };
}

// ---------------------------------------------------------------------------
// The facts for one unit (the Analyse button on the unit page).
// ---------------------------------------------------------------------------

export function buildUnitFacts(input: AdvisorInput, unitTag: string): Facts | null {
  const groups = groupEquipment(input.equipment);
  const group = groups.find((candidate) => candidate.units.some((unit) => unit.tag_no === unitTag));
  const unit = group?.units.find((candidate) => candidate.tag_no === unitTag);
  if (!group || !unit) return null;

  const mine = input.requests.filter((request) => request.unit === unitTag);
  const repeats = repeatInfos(mine, input.today).sort((a, b) => b.times - a.times);
  const allRepeats = repeatInfos(input.requests, input.today);
  const partNos = new Set(mine.map(partNoOf).filter((no): no is string => no !== null));
  const parts = partFacts(input).filter((part) => partNos.has(part.part_no));
  const flags = qualityFlags({ ...input, requests: mine }, groups);

  const facts: Record<string, unknown> = {
    notes: [NOTES.today_is, NOTES.next_service, NOTES.repeats, NOTES.suggested_interval_months, NOTES.suggested_order_quantity, NOTES.expected_return_date],
    today: formatDate(input.today),
    unit: {
      unit: unit.tag_no,
      equipment: group.name,
      running_status: unit.running_status,
      accessories: unit.accessories.length,
      cover: COVER_LABEL[group.cover],
      units_left: group.unitsLeft,
      priority_from_units_left: group.priority,
      units_of_this_equipment: group.units.map((item) => ({ unit: item.tag_no, running_status: item.running_status })),
    },
    service: serviceFacts(unit, repeats, input.today),
    repeat_faults_on_this_unit: repeats,
    open_requests_on_this_unit: mine
      .filter(isOpen)
      .map((request) => ({
        request_no: request.request_no,
        tag: request.tag_no,
        job: request.work_description,
        status: request.status,
        part_status: request.part_status,
        equipment_stopped: request.equipment_stopped,
      })),
    expected_return: expectedReturns(input, input.today, unitTag),
    change_over: changeOverFacts(group, input, allRepeats, input.today),
    parts_used_on_this_unit: parts,
    parts_failing_early_on_this_unit: flags.filter((flag) => flag.fails_before_next_service),
    latest_requests: [...mine]
      .sort((a, b) => b.request_date.localeCompare(a.request_date) || b.request_no.localeCompare(a.request_no))
      .slice(0, 10)
      .map((request) => ({
        request_no: request.request_no,
        date: formatDate(request.request_date),
        tag: request.tag_no,
        job: request.work_description,
        work_type: request.work_type,
        status: request.status,
        part: partNoOf(request),
        part_wait_hours: request.part_wait_hours,
      })),
  };
  return { facts, evidence: evidenceOf(facts) };
}
