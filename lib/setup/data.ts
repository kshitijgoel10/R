import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type EssentialsForm, type MemberRow, formFromRows } from "./essentials";
import { type TasteDish, type TasteScore, pickTasteDishes } from "./taste";

// Everything here runs as the signed-in user, so RLS limits it to their household.

export async function loadTaste(
  supabase: SupabaseClient,
): Promise<{ dishes: TasteDish[]; answers: Record<string, TasteScore> }> {
  const [{ data: dishes, error }, { data: scores, error: scoreError }] = await Promise.all([
    supabase.from("dishes").select("id, name_en, name_hi, ingredients"),
    supabase.from("taste_scores").select("dish_id, initial_score"),
  ]);
  if (error) throw error;
  if (scoreError) throw scoreError;
  const picked = pickTasteDishes((dishes ?? []) as TasteDish[]);
  const answers: Record<string, TasteScore> = {};
  for (const s of scores ?? []) answers[s.dish_id as string] = s.initial_score as TasteScore;
  return { dishes: picked, answers };
}

export async function loadEssentials(supabase: SupabaseClient): Promise<EssentialsForm> {
  const [household, members, cooks, rules] = await Promise.all([
    supabase.from("households").select("pin_code").maybeSingle(),
    supabase
      .from("members")
      .select("id, name, goal, default_roti, eats_dinner_at_home")
      .order("sort_order")
      .order("name"),
    supabase.from("cooks").select("name, whatsapp_phone, arrival_time, days_off").order("id").limit(1),
    supabase.from("food_rules").select("diet, no_egg_weekdays").maybeSingle(),
  ]);
  for (const r of [household, members, cooks, rules]) if (r.error) throw r.error;
  return formFromRows({
    pinCode: household.data?.pin_code ?? null,
    members: (members.data ?? []) as Pick<
      MemberRow,
      "id" | "name" | "goal" | "default_roti" | "eats_dinner_at_home"
    >[],
    cook: cooks.data?.[0] ?? null,
    rules: rules.data ?? null,
  });
}

export type SetupSummary = {
  people: number;
  usualRoti: number;
  tasteAnswered: number;
};

// Setup counts as done once there is at least one person.
export async function loadSetupSummary(supabase: SupabaseClient): Promise<SetupSummary | null> {
  const [members, taste] = await Promise.all([
    supabase.from("members").select("default_roti, eats_dinner_at_home"),
    supabase.from("taste_scores").select("dish_id", { count: "exact", head: true }),
  ]);
  if (members.error) throw members.error;
  if (taste.error) throw taste.error;
  const rows = members.data ?? [];
  if (rows.length === 0) return null;
  return {
    people: rows.length,
    usualRoti: rows.reduce((sum, m) => (m.eats_dinner_at_home ? sum + m.default_roti : sum), 0),
    tasteAnswered: taste.count ?? 0,
  };
}
