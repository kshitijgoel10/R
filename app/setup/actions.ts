"use server";

import { revalidatePath } from "next/cache";
import { ensureHousehold } from "@/lib/household";
import { dropFutureDrafts } from "@/lib/planner/service";
import {
  type FieldErrors,
  type MemberRow,
  toCookFields,
  toFoodRuleFields,
  toMemberRow,
  validateEssentials,
} from "@/lib/setup/essentials";
import { tasteAnswersSchema } from "@/lib/setup/taste";
import { createClient } from "@/lib/supabase/server";

async function signedInClient() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  return supabase;
}

// Taste answers. Called after each tap (best effort) and again with every answer
// when the screen finishes, so a dropped request is caught. Safe to repeat.
export async function saveTasteAnswers(input: unknown): Promise<{ ok: boolean }> {
  const parsed = tasteAnswersSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  if (parsed.data.length === 0) return { ok: true };

  const supabase = await signedInClient();
  if (!supabase) return { ok: false };
  const household = await ensureHousehold(supabase);

  const now = new Date().toISOString();
  // Upsert sets only these columns, so learned_weight is kept on a re-answer.
  const { error } = await supabase.from("taste_scores").upsert(
    parsed.data.map((a) => ({
      household_id: household.id,
      dish_id: a.dishId,
      initial_score: a.score,
      updated_at: now,
    })),
    { onConflict: "household_id,dish_id" },
  );
  if (error) {
    console.error("saveTasteAnswers failed", error.message);
    return { ok: false };
  }
  // A draft dinner made before these answers is planned again on the next visit.
  await dropFutureDrafts(supabase, household.id);
  return { ok: true };
}

export type SaveEssentialsResult = { ok: true } | { ok: false; errors?: FieldErrors };

// Essentials: people, who cooks, egg days and PIN code. Each step replaces what
// was there, so running it twice (a retry after a dropped connection) is safe.
export async function saveEssentials(input: unknown): Promise<SaveEssentialsResult> {
  const result = validateEssentials(input);
  if (!result.ok) return { ok: false, errors: result.errors };
  const e = result.data;

  const supabase = await signedInClient();
  if (!supabase) return { ok: false };

  try {
    const household = await ensureHousehold(supabase);
    const hid = household.id;

    const { error: hErr } = await supabase
      .from("households")
      .update({ pin_code: e.pinCode || null })
      .eq("id", hid);
    if (hErr) throw hErr;

    const { error: rErr } = await supabase
      .from("food_rules")
      .upsert({ household_id: hid, ...toFoodRuleFields(e) }, { onConflict: "household_id" });
    if (rErr) throw rErr;

    // People: update the ones we know, add new ones, then remove whoever was
    // taken off the list. Ids from the browser are only trusted if they are
    // already in this household.
    const { data: existing, error: mErr } = await supabase
      .from("members")
      .select("id, role, age_band");
    if (mErr) throw mErr;
    const known = new Map(
      (existing ?? []).map((m) => [m.id as string, m as Pick<MemberRow, "id" | "role" | "age_band">]),
    );
    const rows = e.members.map((m, i) => {
      const id = m.id && known.has(m.id) ? m.id : crypto.randomUUID();
      return toMemberRow({ ...m, id }, i, hid, known.get(id));
    });
    const { error: upErr } = await supabase.from("members").upsert(rows, { onConflict: "id" });
    if (upErr) throw upErr;
    const keep = rows.map((r) => r.id);
    const { error: delErr } = await supabase
      .from("members")
      .delete()
      .eq("household_id", hid)
      .not("id", "in", `(${keep.join(",")})`);
    if (delErr) throw delErr;

    // One cook per household for the MVP.
    const cook = toCookFields(e.cooking);
    const { data: cooks, error: cErr } = await supabase
      .from("cooks")
      .select("id, whatsapp_phone")
      .order("id");
    if (cErr) throw cErr;
    const current = cooks?.[0];
    if (!cook) {
      if (cooks && cooks.length > 0) {
        const { error } = await supabase.from("cooks").delete().eq("household_id", hid);
        if (error) throw error;
      }
    } else if (current) {
      // Her consent was given for one number; a new number has to be asked again.
      const numberChanged = current.whatsapp_phone !== cook.whatsapp_phone;
      const { error } = await supabase
        .from("cooks")
        .update(numberChanged ? { ...cook, consent_given_at: null } : cook)
        .eq("id", current.id);
      if (error) throw error;
      if (cooks.length > 1) {
        const { error: extraErr } = await supabase
          .from("cooks")
          .delete()
          .eq("household_id", hid)
          .neq("id", current.id);
        if (extraErr) throw extraErr;
      }
    } else {
      const { error } = await supabase.from("cooks").insert({ household_id: hid, ...cook });
      if (error) throw error;
    }
  } catch (err) {
    console.error("saveEssentials failed", err);
    return { ok: false };
  }

  // Draft dinners made with the old details are planned again on the next visit.
  await dropFutureDrafts(supabase, (await ensureHousehold(supabase)).id);
  revalidatePath("/");
  revalidatePath("/setup/essentials");
  return { ok: true };
}
