import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { chooseDinnerOutput } from "./prompts/choose-dinner";
import type { ModelCall } from "./choose";

const DEFAULT_MODEL = "claude-opus-5-5";

// Returns null when no API key is set: the planner then uses its own pick.
export function dinnerModelCall(): ModelCall | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  const client = new Anthropic({ timeout: 20_000, maxRetries: 1 });
  const model = process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODEL;
  return async (system, user) => {
    const res = await client.messages.parse({
      model,
      max_tokens: 2000,
      // Picking one of three is a small job: keep it quick.
      output_config: { effort: "low", format: zodOutputFormat(chooseDinnerOutput) },
      system,
      messages: [{ role: "user", content: user }],
    });
    if (res.stop_reason !== "end_turn") throw new Error(`stop_reason ${res.stop_reason}`);
    return res.parsed_output;
  };
}
