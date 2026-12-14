import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { chooseDinner } from "@/lib/ai/choose";
import { dinnerModelCall } from "@/lib/ai/client";
import { eveningWeather } from "@/lib/weather";
import { addDays, longDate, todayIn, weekdayOf } from "./dates";
import { normalizeIngredient } from "./ingredients";
import { makePlates, type Plates } from "./plates";
import { reasonFacts, reasonText } from "./reason";
import { rankDishes } from "./score";
import type { FoodRules, Mood, PlanContext, PlannerDish, PlannerMember, ScoredDish, Weather } from "./types";

// Runs either as the signed-in user (RLS keeps it to their household) or with the
// service role from scheduled jobs and the WhatsApp webhook. Every query names the
// household explicitly so both paths behave the same.

export type PlanRow = {
  id: string;
  household_id: string;
  plan_date: string;
  dish_id: string | null;
  status: "draft" | "confirmed" | "changed" | "skipped";
  roti_total: number | null;
  guests: number;
  people_out: string[];
  reason: string | null;
  per_person_notes: Record<string, { roti: number | null; notes: string[] }>;
  confirmed_by: "user" | "silence" | null;
  cook_message_sent_at: string | null;
};

type Household = { id: string; pin_code: string | null; timezone: string };

export type PlanData = {
  household: Household;
  members: PlannerMember[];
  rules: FoodRules;
  dishes: PlannerDish[];
  taste: PlanContext["taste"];
  pantryIn: string[];
  pantryOut: string[];
};

const DEFAULT_RULES: FoodRules = { diet: "veg", no_egg_weekdays: [], dislikes: [], fasting_weekdays: [] };
const PLAN_COLUMNS =
  "id, household_id, plan_date, dish_id, status, roti_total, guests, people_out, reason, per_person_notes, confirmed_by, cook_message_sent_at";

function must<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw r.error;
  return r.data;
}

// Without householdId, the caller's own household (RLS returns only that one).
export async function loadPlanData(supabase: SupabaseClient, householdId?: string): Promise<PlanData | null> {
  let hq = supabase.from("households").select("id, pin_code, timezone");
  if (householdId) hq = hq.eq("id", householdId);
  const h = must(await hq.maybeSingle()) as Household | null;
  if (!h) return null;
  const [members, rules, dishes, taste, pantry] = await Promise.all([
    supabase
      .from("members")
      .select("id, name, goal, default_roti, eats_dinner_at_home")
      .eq("household_id", h.id)
      .order("sort_order"),
    supabase
      .from("food_rules")
      .select("diet, no_egg_weekdays, dislikes, fasting_weekdays")
      .eq("household_id", h.id)
      .maybeSingle(),
    supabase
      .from("dishes")
      .select("id, name_en, name_hi, tags, ingredients, minutes, approx_protein_g, has_egg, has_roti"),
    supabase.from("taste_scores").select("dish_id, initial_score, learned_weight").eq("household_id", h.id),
    supabase
      .from("pantry_signals")
      .select("item, state, created_at")
      .eq("household_id", h.id)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);
  const tasteMap: PlanContext["taste"] = {};
  for (const t of must(taste) ?? []) {
    tasteMap[t.dish_id as string] = { score: t.initial_score as -1 | 0 | 1, learned: Number(t.learned_weight) || 0 };
  }
  // The newest signal per item wins.
  const seen = new Set<string>();
  const pantryIn: string[] = [];
  const pantryOut: string[] = [];
  for (const p of must(pantry) ?? []) {
    // Older rows and the cook's replies may be in Hindi or Hinglish.
    const item = normalizeIngredient(String(p.item));
    if (seen.has(item)) continue;
    seen.add(item);
    (p.state === "in" ? pantryIn : pantryOut).push(item);
  }

  return {
    household: h,
    members: (must(members) ?? []) as PlannerMember[],
    rules: (must(rules) as FoodRules | null) ?? DEFAULT_RULES,
    dishes: (must(dishes) ?? []) as PlannerDish[],
    taste: tasteMap,
    pantryIn,
    pantryOut,
  };
}

export function todayFor(household: Household): string {
  return todayIn(household.timezone || "Asia/Kolkata");
}

// Today and the next 6 days: the dates the app plans and lets the family change.
export function weekFor(household: Household): string[] {
  const today = todayFor(household);
  return Array.from({ length: 7 }, (_, i) => addDays(today, i));
}

export function tomorrowFor(household: Household): string {
  return addDays(todayIn(household.timezone || "Asia/Kolkata"), 1);
}

async function recentPlans(supabase: SupabaseClient, householdId: string, date: string) {
  const rows = must(
    await supabase
      .from("plans")
      .select("plan_date, dish_id, status")
      .eq("household_id", householdId)
      .eq("meal", "dinner")
      .gte("plan_date", addDays(date, -6))
      .lt("plan_date", date)
      .order("plan_date", { ascending: false }),
  ) as { plan_date: string; dish_id: string | null; status: string }[];
  const eaten = rows.filter((r) => r.dish_id && r.status !== "skipped");
  return {
    recentDishIds: eaten.map((r) => r.dish_id as string),
    yesterdayDishId: eaten.find((r) => r.plan_date === addDays(date, -1))?.dish_id ?? null,
  };
}

export async function buildContext(
  supabase: SupabaseClient,
  data: PlanData,
  date: string,
  extras: Partial<Pick<PlanContext, "mood" | "exclude" | "guests" | "peopleOut" | "weather">> = {},
): Promise<PlanContext> {
  const recent = await recentPlans(supabase, data.household.id, date);
  return {
    householdId: data.household.id,
    date,
    weekday: weekdayOf(date),
    rules: data.rules,
    members: data.members,
    taste: data.taste,
    ...recent,
    pantryIn: data.pantryIn,
    pantryOut: data.pantryOut,
    weather: extras.weather ?? null,
    mood: extras.mood ?? null,
    exclude: extras.exclude ?? [],
    guests: extras.guests ?? 0,
    peopleOut: extras.peopleOut ?? [],
  };
}

function platesJson(p: Plates): PlanRow["per_person_notes"] {
  return Object.fromEntries(p.plates.map((x) => [x.memberId, { roti: x.roti, notes: x.notes }]));
}

function weatherWords(w: Weather | null): string | null {
  if (!w) return null;
  const t = w.maxTempC !== null ? `, up to ${w.maxTempC}°C` : "";
  return w.kind === "rain" ? `rain likely in the evening${t}` : w.kind === "hot" ? `hot${t}` : w.kind === "cold" ? `cold${t}` : `clear${t}`;
}

// Choose a dish for `date`: rules and scores in code, then the model picks one of
// the top 3 and writes the reason. Without a key, or if it fails, the top dish.
async function choose(ctx: PlanContext, data: PlanData, useModel = true): Promise<{ top: ScoredDish; reason: string } | null> {
  const ranked = rankDishes(data.dishes, ctx, 3);
  if (ranked.length === 0) return null;
  const eating = ctx.members.filter((m) => m.eats_dinner_at_home && !ctx.peopleOut.includes(m.id));
  const result = await chooseDinner(
    {
      date: longDate(ctx.date),
      weather: weatherWords(ctx.weather),
      people: eating.map((m) => ({ name: m.name, goal: m.goal })),
      mood: ctx.mood,
      candidates: ranked.map((s) => ({ id: s.dish.id, name: s.dish.name_en, minutes: s.dish.minutes, facts: reasonFacts(s) })),
    },
    { dish_id: ranked[0].dish.id, reason: reasonText(ranked[0]) },
    useModel ? dinnerModelCall() : null,
  );
  const top = ranked.find((s) => s.dish.id === result.dish_id) ?? ranked[0];
  return { top, reason: result.reason };
}

// Tomorrow's plan, made the first time someone looks. Safe to run twice at once:
// the (household, date, meal) unique key keeps one row, and both readers get it.
// draft: a first pick for a later day in the week view. No model call and no
// weather (the forecast only reaches a few days), so a whole week stays quick.
export async function ensurePlan(
  supabase: SupabaseClient,
  data: PlanData,
  date: string,
  opts: { draft?: boolean } = {},
): Promise<PlanRow | null> {
  const existing = await planFor(supabase, data.household.id, date);
  if (existing) return existing;
  if (data.members.length === 0) return null;

  const weather = opts.draft ? null : await eveningWeather(data.household.pin_code, date);
  const ctx = await buildContext(supabase, data, date, { weather });
  const chosen = await choose(ctx, data, !opts.draft);
  if (!chosen) return null;
  const plates = makePlates(chosen.top.dish, ctx);

  const { error } = await supabase.from("plans").upsert(
    {
      household_id: data.household.id,
      plan_date: date,
      meal: "dinner",
      dish_id: chosen.top.dish.id,
      status: "draft",
      roti_total: plates.rotiTotal,
      reason: chosen.reason,
      per_person_notes: platesJson(plates),
    },
    { onConflict: "household_id,plan_date,meal", ignoreDuplicates: true },
  );
  if (error) throw error;
  return planFor(supabase, data.household.id, date);
}

export async function planFor(supabase: SupabaseClient, householdId: string, date: string): Promise<PlanRow | null> {
  return must(
    await supabase
      .from("plans")
      .select(PLAN_COLUMNS)
      .eq("household_id", householdId)
      .eq("plan_date", date)
      .eq("meal", "dinner")
      // Next.js memoizes identical GETs during a render, so the read after
      // ensurePlan's insert would return the earlier "not found". A fresh
      // signal opts this query out.
      .abortSignal(new AbortController().signal)
      .maybeSingle(),
  ) as PlanRow | null;
}

export type Option = { id: string; name: string; nameHi: string; minutes: number | null; reason: string };

// Three other dishes for the Change sheet, optionally for a mood.
export async function alternatives(
  supabase: SupabaseClient,
  data: PlanData,
  plan: PlanRow,
  mood: Mood | null,
): Promise<Option[]> {
  const ctx = await buildContext(supabase, data, plan.plan_date, {
    mood,
    exclude: plan.dish_id ? [plan.dish_id] : [],
    guests: plan.guests,
    peopleOut: plan.people_out,
  });
  return rankDishes(data.dishes, ctx, 3).map((s) => ({
    id: s.dish.id,
    name: s.dish.name_en,
    nameHi: s.dish.name_hi,
    minutes: s.dish.minutes,
    reason: reasonText(s),
  }));
}

// Recompute roti and plates after any change, and save them with the plan.
export async function updatePlan(
  supabase: SupabaseClient,
  data: PlanData,
  plan: PlanRow,
  patch: Partial<Pick<PlanRow, "dish_id" | "status" | "guests" | "people_out" | "reason" | "confirmed_by">>,
): Promise<void> {
  const next = { ...plan, ...patch };
  const dish = data.dishes.find((d) => d.id === next.dish_id);
  const ctx = await buildContext(supabase, data, next.plan_date, { guests: next.guests, peopleOut: next.people_out });
  const plates = dish ? makePlates(dish, ctx) : { rotiTotal: 0, plates: [] };
  const { error } = await supabase
    .from("plans")
    .update({ ...patch, roti_total: plates.rotiTotal, per_person_notes: platesJson(plates) })
    .eq("id", plan.id);
  if (error) throw error;
}

export async function getPlan(supabase: SupabaseClient, planId: string): Promise<PlanRow | null> {
  return must(await supabase.from("plans").select(PLAN_COLUMNS).eq("id", planId).maybeSingle()) as PlanRow | null;
}

export async function logEvent(supabase: SupabaseClient, plan: PlanRow, kind: string, eventData: object = {}) {
  const { error } = await supabase
    .from("plan_events")
    .insert({ household_id: plan.household_id, plan_id: plan.id, kind, data: eventData });
  if (error) console.error("plan_events insert failed", error.message);
}

// Drafts for today onward are re-made after setup changes; confirmed or changed
// plans are the family's decision and stay.
export async function dropFutureDrafts(supabase: SupabaseClient, householdId: string, timezone = "Asia/Kolkata") {
  const { error } = await supabase
    .from("plans")
    .delete()
    .eq("household_id", householdId)
    .eq("status", "draft")
    .gte("plan_date", todayIn(timezone));
  if (error) console.error("dropFutureDrafts failed", error.message);
}
