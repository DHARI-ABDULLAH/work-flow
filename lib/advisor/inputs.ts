import { repeatFaults, type RepeatInput } from "../equipment";
import { splitPart } from "../format";
import type { RoleId } from "../roles";
import type { AdvisorInput } from "./types";

/**
 * What the app sends to the AI, in a few words with real numbers, for the
 * "How it works" strip and the line under saved advice. The numbers come from
 * the same code that calculates the facts, so they are the numbers Claude reads.
 */

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const isOpen = (request: { status: string }) => request.status !== "Done" && request.status !== "Cancelled";

/** For a role, across all equipment. */
export function roleInputs(input: AdvisorInput, role: RoleId): string[] {
  const open = input.requests.filter(isOpen);
  const repeats = repeatFaults(input.requests).length;

  if (role === "operator") {
    const stopped = input.equipment.filter((row) => row.running_status === "OUT OF SERVICE").length;
    return [count(open.length, "open request"), count(stopped, "stopped unit"), count(repeats, "repeat fault")];
  }
  if (role === "engineer") {
    const serviced = input.equipment.filter((row) => row.running_status !== null && row.service_every_months).length;
    return [
      count(open.length, "open request"),
      count(repeats, "repeat fault"),
      count(serviced, "unit") + " with service dates",
    ];
  }
  const withPart = open.filter((request) => request.spare_part).length;
  const below = input.parts.filter((part) => part.in_store < part.minimum_stock).length;
  return [
    count(withPart, "open request") + " with a spare part",
    count(input.parts.length, "spare part"),
    `${below} below minimum`,
  ];
}

/** For one unit and its accessories. `requests` are the requests of that unit. */
export function unitInputs(unit: string, requests: (RepeatInput & { spare_part: string | null })[]): string[] {
  const parts = new Set(requests.map((request) => splitPart(request.spare_part)?.partNo).filter(Boolean));
  return [
    `${count(requests.length, "request")} on ${unit}`,
    count(repeatFaults(requests).length, "repeat fault"),
    count(parts.size, "spare part") + " used",
  ];
}
