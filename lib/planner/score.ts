import type { Goal } from "@/lib/setup/essentials";
import { allowedDishes } from "./filter";
import { MOODS, type PlanContext, type PlannerDish, type Reason, type ScoredDish, type WeatherKind } from "./types";

// Weather → the tags that suit it (docs/PRODUCT_SPEC.md, Rules).
const WEATHER_TAGS: Record<WeatherKind, string[]> = {
  rain: ["rainy", "comfort"],
  hot: ["light"],
  cold: ["comfort"],
  normal: [],
};

// Which dish tag serves which member goal.
const GOAL_TAGS: Partial<Record<Goal, string>> = {
  more_protein: "high_protein",
  lose_weight: "light",
  toddler: "kid_friendly",
  low_salt: "light",
};

// Rough family of a dish, so two paneer nights in a row count as a repeat in spirit.
export function dishType(d: Pick<PlannerDish, "name_en" | "ingredients">): string {
  const text = [d.name_en, ...d.ingredients].join(" ").toLowerCase();
  if (text.includes("paneer")) return "paneer";
  if (/(rajma|chole|chana|lobia|kala chana|sprouts|soya)/.test(text)) return "pulses";
  if (/\bdal\b|khichdi/.test(text)) return "dal";
  if (/paratha|thepla|bhature|chilla|pav/.test(text)) return "bread";
  if (/\brice\b|pulao|biryani/.test(text)) return "rice";
  return "sabzi";
}

// Simple hash so exploration is the same on every run for a household and day.
export function exploreToday(householdId: string, date: string): boolean {
  let h = 0;
  for (const c of `${householdId}:${date}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 10 === 0;
}

// Score one allowed dish (docs/PLANNER.md §2). Reasons are kept only when true.
export function scoreDish(dish: PlannerDish, ctx: PlanContext, allDishes: PlannerDish[] = []): ScoredDish {
  let score = 0;
  const reasons: Reason[] = [];
  const taste = ctx.taste[dish.id];

  if (taste?.score === 1) {
    score += 3;
    reasons.push({ kind: "love" });
  } else if (taste?.score === 0) {
    score += 1;
    reasons.push({ kind: "okay" });
  }
  score += taste?.learned ?? 0;

  if (ctx.weather && WEATHER_TAGS[ctx.weather.kind].some((t) => dish.tags.includes(t))) {
    score += 2;
    reasons.push({ kind: "weather", weather: ctx.weather.kind });
  }

  const atHome = dish.ingredients.find((i) => ctx.pantryIn.includes(i.toLowerCase()));
  if (atHome) {
    score += 2;
    reasons.push({ kind: "in_pantry", item: atHome });
  }

  // Food already at home comes first (rule 6), so a dish that needs something
  // that has run out drops back. It isn't ruled out: the family can still buy it.
  if (dish.ingredients.some((i) => ctx.pantryOut.includes(i.toLowerCase()))) score -= 2;

  const eating = ctx.members.filter((m) => m.eats_dinner_at_home && !ctx.peopleOut.includes(m.id));
  const byGoal = new Map<Goal, string[]>();
  for (const m of eating) {
    const tag = GOAL_TAGS[m.goal];
    if (tag && dish.tags.includes(tag)) {
      score += 1;
      byGoal.set(m.goal, [...(byGoal.get(m.goal) ?? []), m.name]);
    }
  }
  for (const [goal, names] of byGoal) reasons.push({ kind: "goal", goal, names });

  const yesterday = ctx.yesterdayDishId ? allDishes.find((d) => d.id === ctx.yesterdayDishId) : undefined;
  if (yesterday && dishType(yesterday) !== dishType(dish)) {
    score += 1;
    reasons.push({ kind: "variety" });
  }

  if (ctx.mood && dish.tags.includes(MOODS[ctx.mood])) {
    score += 4;
    reasons.push({ kind: "mood", mood: ctx.mood });
  }

  if (!taste && exploreToday(ctx.householdId, ctx.date)) {
    const loved = allDishes.filter((d) => ctx.taste[d.id]?.score === 1);
    const similar = loved.some((l) =>
      l.tags.some((t) => t !== "has_roti" && dish.tags.includes(t)),
    );
    if (similar) {
      score += 2;
      reasons.push({ kind: "new_try" });
    }
  }

  return { dish, score, reasons };
}

// Filter, score and keep the best `count`. Ties go to the quicker dish, then by name,
// so the same inputs always give the same plan.
export function rankDishes(dishes: PlannerDish[], ctx: PlanContext, count = 3): ScoredDish[] {
  let pool = allowedDishes(dishes, ctx);
  // A mood narrows the choice when there are enough dishes that fit it.
  if (ctx.mood) {
    const fit = pool.filter((d) => d.tags.includes(MOODS[ctx.mood!]));
    if (fit.length >= count) pool = fit;
  }
  return pool
    .map((d) => scoreDish(d, ctx, dishes))
    .sort(
      (a, b) =>
        b.score - a.score ||
        (a.dish.minutes ?? 999) - (b.dish.minutes ?? 999) ||
        a.dish.name_en.localeCompare(b.dish.name_en),
    )
    .slice(0, count);
}
