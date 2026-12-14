import { z } from "zod";

// Prompt: choose tomorrow's dinner from the planner's top candidates and say why
// in one line. The planner has already applied every hard rule, so the model only
// picks and explains (docs/PLANNER.md §5).

export type ChooseDinnerInput = {
  date: string; // "Tuesday 15 December"
  weather: string | null;
  people: { name: string; goal: string }[];
  mood: string | null;
  candidates: { id: string; name: string; facts: string[]; minutes: number | null }[];
};

export const chooseDinnerOutput = z.object({
  dish_id: z.string(),
  reason: z.string().min(1).max(160),
});
export type ChooseDinnerOutput = z.infer<typeof chooseDinnerOutput>;

export const CHOOSE_DINNER_SYSTEM = `You help an Indian family decide tomorrow's home-cooked dinner.
You get up to three dishes that already respect every family rule (diet, egg days, dislikes, no repeats).
Pick the one that best suits tomorrow, and write one short reason the family will read on their phone.

Rules for the reason:
- At most 20 words, plain warm English, no emoji, no exclamation marks.
- Use only the facts listed for the dish you pick. Never invent ingredients, leftovers or history.
- Never give calories, grams or other health numbers. Never comment on anyone's weight.
- Don't repeat the dish name.

Reply with JSON only: {"dish_id": "<one of the given ids>", "reason": "<the reason>"}.`;

export function chooseDinnerUserMessage(input: ChooseDinnerInput): string {
  const lines = [
    `Dinner for: ${input.date}`,
    `Weather: ${input.weather ?? "unknown"}`,
    `People eating: ${input.people.map((p) => (p.goal === "none" ? p.name : `${p.name} (${p.goal.replace("_", " ")})`)).join(", ") || "the family"}`,
  ];
  if (input.mood) lines.push(`They asked for something: ${input.mood}`);
  lines.push("", "Dishes:");
  for (const c of input.candidates) {
    lines.push(`- id ${c.id}: ${c.name}${c.minutes ? `, about ${c.minutes} min` : ""}`);
    for (const f of c.facts) lines.push(`  fact: ${f}`);
  }
  return lines.join("\n");
}

// The output must name one of the candidates.
export function parseChooseDinner(raw: unknown, candidateIds: string[]): ChooseDinnerOutput | null {
  const parsed = chooseDinnerOutput.safeParse(raw);
  if (!parsed.success || !candidateIds.includes(parsed.data.dish_id)) return null;
  return { dish_id: parsed.data.dish_id, reason: parsed.data.reason.trim() };
}
