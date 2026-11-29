import type { Priority } from "../types";
import type { Advice, Confidence, Recommendation } from "./types";

const PRIORITIES: Priority[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
const CONFIDENCES: Confidence[] = ["high", "medium", "low"];

const clip = (value: unknown, max: number): string =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";

export type Checked =
  | { ok: true; recommendations: Recommendation[]; removedEvidence: string[] }
  | { ok: false; reason: string };

/**
 * Turns the AI's text into recommendations the app can trust:
 *  - it must be JSON in the agreed shape;
 *  - request numbers the AI cited that are not in the data are removed
 *    (and, if none is left, the confidence is lowered to "low");
 *  - the most urgent recommendation comes first.
 */
export function checkAdvice(text: string, allowedEvidence: Set<string>, max = 6): Checked {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, reason: "The answer was not valid JSON." };
  }
  const list = (data as { recommendations?: unknown })?.recommendations;
  if (!Array.isArray(list)) return { ok: false, reason: "The answer has no recommendations list." };

  const removed: string[] = [];
  const recommendations: Recommendation[] = [];
  for (const item of list) {
    if (typeof item !== "object" || item === null) continue;
    const raw = item as Record<string, unknown>;
    const title = clip(raw.title, 80);
    const action = clip(raw.action, 400);
    if (!title || !action) continue;

    const cited = Array.isArray(raw.evidence) ? raw.evidence.map((value) => clip(value, 12).toUpperCase()) : [];
    const real = [...new Set(cited.filter((no) => allowedEvidence.has(no)))].slice(0, 8);
    removed.push(...cited.filter((no) => no !== "" && !allowedEvidence.has(no)));

    const priority = PRIORITIES.includes(raw.priority as Priority) ? (raw.priority as Priority) : "MEDIUM";
    let confidence = CONFIDENCES.includes(raw.confidence as Confidence) ? (raw.confidence as Confidence) : "low";
    const saidNotEnough = /^not enough data/i.test(title);
    // Advice that cites nothing real is shown, but never as confident.
    if (real.length === 0 && !saidNotEnough) confidence = "low";

    recommendations.push({ title, priority, action, reason: clip(raw.reason, 600), evidence: real, confidence });
  }
  if (recommendations.length === 0) return { ok: false, reason: "The answer has no usable recommendation." };

  recommendations.sort((a, b) => PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority));
  return { ok: true, recommendations: recommendations.slice(0, max), removedEvidence: [...new Set(removed)] };
}

/** A saved answer read back from the database, checked for shape. */
export function readSavedAdvice(value: unknown): Advice | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as { recommendations?: unknown; meta?: Advice["meta"] };
  if (!Array.isArray(record.recommendations)) return null;
  const recommendations: Recommendation[] = [];
  for (const item of record.recommendations) {
    if (typeof item !== "object" || item === null) continue;
    const raw = item as Record<string, unknown>;
    const title = clip(raw.title, 120);
    const action = clip(raw.action, 400);
    if (!title || !action) continue;
    recommendations.push({
      title,
      action,
      reason: clip(raw.reason, 600),
      priority: PRIORITIES.includes(raw.priority as Priority) ? (raw.priority as Priority) : "MEDIUM",
      confidence: CONFIDENCES.includes(raw.confidence as Confidence) ? (raw.confidence as Confidence) : "low",
      evidence: Array.isArray(raw.evidence) ? raw.evidence.filter((no): no is string => typeof no === "string" && /^SR-\d{4}$/.test(no)) : [],
    });
  }
  return { recommendations, meta: record.meta };
}
