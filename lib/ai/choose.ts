import { type ChooseDinnerInput, type ChooseDinnerOutput, CHOOSE_DINNER_SYSTEM, chooseDinnerUserMessage, parseChooseDinner } from "./prompts/choose-dinner";

// Calls the model with (system, user) and returns its parsed JSON, or throws.
export type ModelCall = (system: string, user: string) => Promise<unknown>;

export type ChooseResult = ChooseDinnerOutput & { source: "ai" | "fallback" };

// Ask the model to choose; on a bad answer retry once, then fall back to the
// planner's own top pick and reason (CLAUDE.md conventions).
export async function chooseDinner(
  input: ChooseDinnerInput,
  fallback: ChooseDinnerOutput,
  call: ModelCall | null,
): Promise<ChooseResult> {
  if (!call || input.candidates.length < 2) return { ...fallback, source: "fallback" };
  const ids = input.candidates.map((c) => c.id);
  const user = chooseDinnerUserMessage(input);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const out = parseChooseDinner(await call(CHOOSE_DINNER_SYSTEM, user), ids);
      if (out) return { ...out, source: "ai" };
    } catch (err) {
      console.error("chooseDinner call failed", err instanceof Error ? err.message : err);
    }
  }
  return { ...fallback, source: "fallback" };
}
