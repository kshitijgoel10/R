"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { notifyCookOfChange } from "@/lib/jobs/cook-update";
import { whyNot } from "@/lib/planner/filter";
import { reasonText } from "@/lib/planner/reason";
import { scoreDish } from "@/lib/planner/score";
import {
  type Option,
  alternatives,
  buildContext,
  getPlan,
  loadPlanData,
  logEvent,
  updatePlan,
} from "@/lib/planner/service";
import { MOODS, type Mood } from "@/lib/planner/types";
import { createClient } from "@/lib/supabase/server";

const planId = z.uuid();
const mood = z.enum(Object.keys(MOODS) as [Mood, ...Mood[]]).nullable();

async function session(id: unknown) {
  const parsed = planId.safeParse(id);
  if (!parsed.success) return null;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  // RLS returns only plans of the caller's household.
  const [plan, data] = await Promise.all([getPlan(supabase, parsed.data), loadPlanData(supabase)]);
  if (!plan || !data) return null;
  return { supabase, plan, data };
}

type Result = { ok: boolean };

export async function confirmPlan(id: string): Promise<Result> {
  const s = await session(id);
  if (!s || s.plan.status === "skipped") return { ok: false };
  await updatePlan(s.supabase, s.data, s.plan, { status: "confirmed", confirmed_by: "user" });
  await logEvent(s.supabase, s.plan, "approved", { by: "user", dish_id: s.plan.dish_id });
  revalidatePath("/");
  return { ok: true };
}

export async function fetchOptions(id: string, m: Mood | null): Promise<Option[] | null> {
  const s = await session(id);
  const parsed = mood.safeParse(m);
  if (!s || !parsed.success) return null;
  return alternatives(s.supabase, s.data, s.plan, parsed.data);
}

export async function swapDish(id: string, dishId: string, m: Mood | null): Promise<Result> {
  const s = await session(id);
  const parsedMood = mood.safeParse(m);
  if (!s || !parsedMood.success || !z.uuid().safeParse(dishId).success) return { ok: false };
  const dish = s.data.dishes.find((d) => d.id === dishId);
  if (!dish) return { ok: false };
  const ctx = await buildContext(s.supabase, s.data, s.plan.plan_date, {
    mood: parsedMood.data,
    guests: s.plan.guests,
    peopleOut: s.plan.people_out,
  });
  // The family can only pick from dishes the rules allow (no egg on no-egg days, etc.).
  if (whyNot(dish, ctx) !== null) return { ok: false };
  await updatePlan(s.supabase, s.data, s.plan, {
    dish_id: dish.id,
    status: "changed",
    confirmed_by: "user",
    reason: reasonText(scoreDish(dish, ctx, s.data.dishes)),
  });
  await logEvent(s.supabase, s.plan, "swapped", { from: s.plan.dish_id, to: dish.id, mood: parsedMood.data });
  await notifyCookOfChange(s.plan.id);
  revalidatePath("/");
  return { ok: true };
}

export async function setEatingOut(id: string, memberIds: string[]): Promise<Result> {
  const s = await session(id);
  const parsed = z.array(z.uuid()).max(20).safeParse(memberIds);
  if (!s || !parsed.success) return { ok: false };
  const home = s.data.members.filter((m) => m.eats_dinner_at_home).map((m) => m.id);
  const out = parsed.data.filter((m) => home.includes(m));
  const everyone = home.length > 0 && out.length === home.length;
  const status = everyone ? "skipped" : s.plan.status === "skipped" ? "changed" : s.plan.status;
  await updatePlan(s.supabase, s.data, s.plan, { people_out: out, status });
  // "back_home": nobody is out any more (e.g. "Plan dinner at home after all").
  const kind = everyone ? "skipped" : out.length > 0 ? "eating_out" : "back_home";
  await logEvent(s.supabase, s.plan, kind, { members: out });
  await notifyCookOfChange(s.plan.id);
  revalidatePath("/");
  return { ok: true };
}

export async function setGuests(id: string, count: number): Promise<Result> {
  const s = await session(id);
  const parsed = z.int().min(0).max(20).safeParse(count);
  if (!s || !parsed.success) return { ok: false };
  await updatePlan(s.supabase, s.data, s.plan, { guests: parsed.data });
  await logEvent(s.supabase, s.plan, "guests", { count: parsed.data });
  await notifyCookOfChange(s.plan.id);
  revalidatePath("/");
  return { ok: true };
}
