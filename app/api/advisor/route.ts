import { NextResponse } from "next/server";
import { ROLE_LABEL } from "@/lib/actions";
import { AdvisorError, askClaude, keyIsSet, modelId } from "@/lib/advisor/claude";
import { loadAdvisorInput } from "@/lib/advisor/data";
import { roleInputs, unitInputs } from "@/lib/advisor/inputs";
import { buildRoleFacts, buildUnitFacts } from "@/lib/advisor/facts";
import { systemPrompt, userMessage } from "@/lib/advisor/prompts";
import type { Advice, AdviceResponse } from "@/lib/advisor/types";
import { checkAdvice } from "@/lib/advisor/validate";
import { todayInKuwait } from "@/lib/format";
import { getSavedAdvice } from "@/lib/requests";
import { getUser } from "@/lib/auth";
import { getRole } from "@/lib/session";
import { getSupabase } from "@/lib/supabase";

/** The function may run up to a minute: the AI call is the slow part. */
export const maxDuration = 60;

/** Shown when the answer could not be kept. The reason is in the server log, not on the page. */
const SAVE_FAILED = "Advice could not be saved. It is shown below but will not be kept.";

/** Asking again within this many seconds is refused, so a double tap does not pay twice. */
const COOLDOWN_SECONDS = 10;

function fail(status: number, message: string) {
  return NextResponse.json({ ok: false, message } satisfies AdviceResponse, { status });
}

/**
 * The one route that calls the Claude API.
 *
 *   POST { scope: "role" }               advice for the signed-in role, across all equipment
 *   POST { scope: "unit", unit: "P-204" } advice for one unit (Operator and Engineer)
 *
 * The code calculates the numbers first, Claude explains and recommends, and the
 * answer is checked and saved in ai_answers. ANTHROPIC_API_KEY stays on the server.
 */
export async function POST(request: Request) {
  // No valid session, no answer: nobody can spend the API key without signing in.
  // (The proxy refuses it first; this check does not depend on the proxy.)
  if (!(await getUser())) return fail(401, "You are signed out. Sign in again.");
  const role = await getRole();
  if (!role) return fail(401, "Choose your role again.");

  let body: { scope?: unknown; unit?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    // An empty body means the role advice.
  }
  const unitScope = body.scope === "unit";
  const unit = unitScope ? String(body.unit ?? "").trim().toUpperCase() : null;
  if (unitScope) {
    if (role.id === "store_keeper") return fail(403, "The unit analysis is for the Operator and the Engineer.");
    if (!unit || !/^[A-Z0-9][A-Z0-9-]{0,20}$/.test(unit)) return fail(400, "This is not a unit tag.");
  }

  if (!keyIsSet()) {
    return fail(
      503,
      "The AI advisor is not set up: ANTHROPIC_API_KEY is missing on the server. Add it in Vercel (Production) and redeploy.",
    );
  }
  const supabase = await getSupabase();
  if (!supabase.ok) return fail(503, `Database not connected. ${supabase.problem}`);

  // A double tap, or someone hammering the button, does not pay for two answers.
  const latest = await getSavedAdvice(role.id, unit);
  if (latest.ok && latest.data) {
    const age = (Date.now() - new Date(latest.data.created_at).getTime()) / 1000;
    if (age >= 0 && age < COOLDOWN_SECONDS) {
      return fail(429, "This advice was just refreshed. Wait a few seconds and try again.");
    }
  }

  const loaded = await loadAdvisorInput(supabase.client, todayInKuwait());
  if (!loaded.ok) return fail(503, loaded.message);

  const built = unit ? buildUnitFacts(loaded.input, unit) : buildRoleFacts(loaded.input, role.id);
  if (!built) return fail(404, `Unit ${unit} was not found.`);

  try {
    const { text, model } = await askClaude(systemPrompt(role.id, unit), userMessage(built.facts));
    const checked = checkAdvice(text, built.evidence, unit ? 4 : 6);
    if (!checked.ok) {
      console.error("Work Flow: advice rejected:", checked.reason);
      return fail(502, "Claude's answer was not in the expected form. Try again.");
    }

    const generatedAt = new Date().toISOString();
    const advice: Advice = {
      recommendations: checked.recommendations,
      meta: {
        model: model || modelId(),
        generated_at: generatedAt,
        scope: unit ? "unit" : "role",
        ...(unit ? { unit } : {}),
        inputs: unit
          ? unitInputs(unit, loaded.input.requests.filter((item) => item.unit === unit))
          : roleInputs(loaded.input, role.id),
        ...(checked.removedEvidence.length ? { removed_evidence: checked.removedEvidence } : {}),
      },
    };

    // Keep the answer so it can be shown first next time. If saving fails the
    // advice is still shown, with a note.
    let saved = false;
    let note: string | null = null;
    try {
      const { error } = await supabase.client.rpc("save_ai_answer", {
        p_role: ROLE_LABEL[role.id],
        p_tag_no: unit,
        p_answer: advice,
      });
      if (error) {
        console.error("Work Flow: saving the advice failed:", error.code, error.message);
        note = SAVE_FAILED;
      } else {
        saved = true;
      }
    } catch (error) {
      console.error("Work Flow: saving the advice threw:", error instanceof Error ? error.name : "Error");
      note = SAVE_FAILED;
    }

    return NextResponse.json({ ok: true, advice, savedAt: generatedAt, saved, note } satisfies AdviceResponse);
  } catch (error) {
    if (error instanceof AdvisorError) return fail(error.status, error.message);
    console.error("Work Flow: advisor failed:", error instanceof Error ? error.name : "Error");
    return fail(500, "The AI advice could not be created. Try again.");
  }
}
