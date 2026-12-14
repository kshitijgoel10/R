import { z } from "zod";

// The 20 dishes shown on the Taste screen, in order. Chosen to cover the
// families of dishes the planner picks between (dals, rajma/chole, paneer,
// everyday sabzi, rice and khichdi, parathas, a weekend treat), so a few
// answers say a lot. Names must match `name_en` in the catalogue.
export const TASTE_DISH_NAMES = [
  "Dal Tadka",
  "Rajma Chawal",
  "Palak Paneer",
  "Aloo Gobi",
  "Moong Dal Khichdi",
  "Chole",
  "Bhindi Masala",
  "Kadhi Chawal",
  "Matar Paneer",
  "Lauki Sabzi",
  "Dal Makhani",
  "Baingan Bharta",
  "Veg Pulao",
  "Aloo Paratha",
  "Mix Veg",
  "Kadai Paneer",
  "Sarson Ka Saag",
  "Malai Kofta",
  "Masoor Dal",
  "Pav Bhaji",
] as const;

export const TASTE_COUNT = TASTE_DISH_NAMES.length;

export type TasteDish = {
  id: string;
  name_en: string;
  name_hi: string;
  ingredients: string[];
};

// Picks the dishes for the Taste screen from whatever is in the catalogue:
// the named 20 first, in order, then other dishes (alphabetical) if some of
// the named ones are missing, so the screen still has 20 when it can.
export function pickTasteDishes<T extends { name_en: string }>(
  catalogue: T[],
  count: number = TASTE_COUNT,
): T[] {
  const byName = new Map(catalogue.map((d) => [d.name_en.toLowerCase(), d]));
  const picked: T[] = [];
  for (const name of TASTE_DISH_NAMES) {
    const dish = byName.get(name.toLowerCase());
    if (dish) picked.push(dish);
    if (picked.length === count) return picked;
  }
  const rest = catalogue
    .filter((d) => !picked.includes(d))
    .sort((a, b) => a.name_en.localeCompare(b.name_en));
  return [...picked, ...rest].slice(0, count);
}

// -1 Never, 0 Okay, 1 Love it (matches taste_scores.initial_score).
export const tasteScoreSchema = z.union([z.literal(-1), z.literal(0), z.literal(1)]);
export type TasteScore = z.infer<typeof tasteScoreSchema>;

export const tasteAnswersSchema = z
  .array(z.object({ dishId: z.uuid(), score: tasteScoreSchema }))
  .max(100);
export type TasteAnswer = z.infer<typeof tasteAnswersSchema>[number];

// Where to start when someone comes back to the screen: the first dish they
// haven't answered, or the end if they've answered them all.
export function firstUnanswered(dishIds: string[], answered: Record<string, TasteScore>): number {
  const i = dishIds.findIndex((id) => !(id in answered));
  return i === -1 ? dishIds.length : i;
}
