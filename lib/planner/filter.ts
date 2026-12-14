import type { PlanContext, PlannerDish } from "./types";

export type RemovedReason =
  | "egg"
  | "non_veg"
  | "dislike"
  | "fasting"
  | "repeat"
  | "never"
  | "excluded";

export function eggAllowed(ctx: Pick<PlanContext, "rules" | "weekday">): boolean {
  return ctx.rules.diet !== "veg" && !ctx.rules.no_egg_weekdays.includes(ctx.weekday);
}

// Hard rules, in code only (docs/PLANNER.md §1). Returns why a dish can't be
// planned, or null if it can.
export function whyNot(dish: PlannerDish, ctx: PlanContext): RemovedReason | null {
  if (ctx.exclude.includes(dish.id)) return "excluded";
  if (dish.tags.includes("non_veg") && ctx.rules.diet !== "non_veg") return "non_veg";
  if ((dish.has_egg || dish.tags.includes("has_egg")) && !eggAllowed(ctx)) return "egg";
  const text = [dish.name_en, ...dish.ingredients].join(" ").toLowerCase();
  if (ctx.rules.dislikes.some((d) => d.trim() && text.includes(d.trim().toLowerCase()))) return "dislike";
  if (ctx.rules.fasting_weekdays.includes(ctx.weekday) && !dish.tags.includes("fasting")) return "fasting";
  if (ctx.recentDishIds.includes(dish.id)) return "repeat";
  if (ctx.taste[dish.id]?.score === -1) return "never";
  return null;
}

export function allowedDishes(dishes: PlannerDish[], ctx: PlanContext): PlannerDish[] {
  return dishes.filter((d) => whyNot(d, ctx) === null);
}
