import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { ADVICE_SCHEMA } from "./prompts";

/**
 * The model, from the Claude docs (Models overview): Claude Opus 5.5, API id
 * "claude-opus-5-5". ANTHROPIC_MODEL can name another model without a new
 * deploy, for example "claude-sonnet-5-5" if answers need to be faster.
 */
export const DEFAULT_MODEL = "claude-opus-5-5";

export function modelId(): string {
  const chosen = process.env.ANTHROPIC_MODEL?.trim();
  return chosen && /^[a-z0-9][a-z0-9.-]{2,60}$/i.test(chosen) ? chosen : DEFAULT_MODEL;
}

/** A failure with a message that is safe and useful to show on the page. */
export class AdvisorError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 502,
  ) {
    super(message);
  }
}

export function keyIsSet(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

/** The key is read here, on the server, and nowhere else. It never goes to the browser. */
function client(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    throw new AdvisorError(
      "no_key",
      "The AI advisor is not set up: ANTHROPIC_API_KEY is missing on the server. Add it in Vercel (Production) and redeploy.",
      503,
    );
  }
  // One attempt: the route must finish inside the function time limit (60 seconds).
  return new Anthropic({ apiKey, maxRetries: 0, timeout: 52_000 });
}

/** Asks Claude and returns the JSON text. Throws AdvisorError with a plain message. */
export async function askClaude(system: string, user: string): Promise<{ text: string; model: string }> {
  const model = modelId();
  try {
    const response = await client().messages.create({
      model,
      max_tokens: 6000,
      system,
      messages: [{ role: "user", content: user }],
      // Thinking is always on for this model; low effort keeps the answer quick,
      // because the numbers are already calculated.
      output_config: { effort: "low", format: { type: "json_schema", schema: ADVICE_SCHEMA as unknown as Record<string, unknown> } },
    });

    if (response.stop_reason === "refusal") {
      throw new AdvisorError("refused", "Claude declined to answer this request. Try again, or ask for it later.");
    }
    if (response.stop_reason === "max_tokens") {
      throw new AdvisorError("truncated", "The answer was cut short before it finished. Try again.");
    }
    const block = response.content.find((item): item is Anthropic.TextBlock => item.type === "text");
    if (!block?.text) throw new AdvisorError("empty", "Claude returned no answer. Try again.");
    return { text: block.text, model: response.model || model };
  } catch (error) {
    if (error instanceof AdvisorError) throw error;
    // Log what failed, never the key or the request.
    console.error("Work Flow: Claude call failed:", error instanceof Error ? error.name : "Error", (error as { status?: number })?.status ?? "");
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      throw new AdvisorError("auth", "Claude rejected the API key. Check ANTHROPIC_API_KEY in Vercel.", 502);
    }
    if (error instanceof Anthropic.NotFoundError) {
      throw new AdvisorError("model", `Claude does not know the model "${model}". Check ANTHROPIC_MODEL, or remove it to use the default.`);
    }
    if (error instanceof Anthropic.RateLimitError) {
      throw new AdvisorError("rate_limit", "Claude is receiving too many requests. Wait a minute and try again.", 429);
    }
    if (error instanceof Anthropic.APIConnectionTimeoutError) {
      throw new AdvisorError("timeout", "Claude took too long to answer. Try again.", 504);
    }
    if (error instanceof Anthropic.APIConnectionError) {
      throw new AdvisorError("network", "Claude could not be reached. Try again.", 502);
    }
    if (error instanceof Anthropic.BadRequestError) {
      throw new AdvisorError("bad_request", "Claude could not accept the request. Check ANTHROPIC_MODEL, or try again later.");
    }
    if (error instanceof Anthropic.APIError && (error.status ?? 0) >= 500) {
      throw new AdvisorError("busy", "Claude is busy or having a problem. Try again in a minute.", 503);
    }
    throw new AdvisorError("unknown", "The AI advice could not be created. Try again.");
  }
}
