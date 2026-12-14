import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeIngredient } from "@/lib/planner/ingredients";
import { type PlanData, type PlanRow, ensurePlan, loadPlanData, planFor } from "@/lib/planner/service";
import { sendOnce } from "@/lib/whatsapp/outbox";
import type { WhatsAppProvider } from "@/lib/whatsapp/types";
import { asLang, cookMessage, familyMessage } from "./compose";
import { type CookTimes, cookMessageDue, cookSendMinutes, datesToLock, familyMessageDue, localClock } from "./schedule";

// One pass over every household: lock plans after 10 PM (silence means yes),
// send the 9 PM family message, send the cook's message at her time.
// Safe to run as often as every minute: every step checks state first and every
// message has an idempotency key.

type HouseholdRow = {
  id: string;
  name: string | null;
  timezone: string;
  family_message_time: string;
  lock_time: string;
  language: string;
  app_users: { id: string; phone: string; whatsapp_opt_in_at: string | null }[];
  cooks: (CookTimes & { id: string; name: string; whatsapp_phone: string; language: string })[];
};

export type TickReport = {
  households: number;
  locked: number;
  familySent: number;
  cookSent: number;
  failed: number;
  errors: string[];
};

export async function openShoppingItems(db: SupabaseClient, householdId: string): Promise<string[]> {
  const { data, error } = await db
    .from("shopping_items")
    .select("item")
    .eq("household_id", householdId)
    .eq("done", false)
    .order("created_at");
  if (error) throw error;
  return [...new Set((data ?? []).map((r) => String(r.item)))];
}

export function toBuyFor(data: PlanData, dishId: string | null, shopping: string[]): string[] {
  const dish = data.dishes.find((d) => d.id === dishId);
  // The shopping list keeps the cook's words ("दही"); skip a missing ingredient
  // ("curd") that is already on it under another name.
  const listed = new Set(shopping.map(normalizeIngredient));
  const missing = dish
    ? dish.ingredients.filter((i) => data.pantryOut.includes(i.toLowerCase()) && !listed.has(normalizeIngredient(i)))
    : [];
  return [...new Set([...shopping, ...missing])];
}

async function lockPlans(db: SupabaseClient, data: PlanData, dates: string[]): Promise<number> {
  let locked = 0;
  for (const date of dates) {
    // A household that never opened the app or got a message still gets a plan.
    const plan = (await planFor(db, data.household.id, date)) ?? (await ensurePlan(db, data, date));
    if (!plan || plan.status !== "draft") continue;
    const { data: rows, error } = await db
      .from("plans")
      .update({ status: "confirmed", confirmed_by: "silence" })
      .eq("id", plan.id)
      .eq("status", "draft") // only if nobody answered meanwhile
      .select("id");
    if (error) throw error;
    if (rows?.length) {
      locked++;
      await db
        .from("plan_events")
        .insert({ household_id: plan.household_id, plan_id: plan.id, kind: "approved", data: { by: "silence" } });
    }
  }
  return locked;
}

async function sendFamily(db: SupabaseClient, wa: WhatsAppProvider, h: HouseholdRow, data: PlanData, date: string, r: TickReport) {
  const recipients = h.app_users.filter((u) => u.whatsapp_opt_in_at);
  if (recipients.length === 0) return;
  const plan = await ensurePlan(db, data, date);
  // Only a plan nobody has acted on yet: a skipped night gets no message, and a
  // plan already confirmed or changed in the app doesn't need asking about.
  if (!plan || plan.status !== "draft") return;
  const dish = data.dishes.find((d) => d.id === plan.dish_id);
  if (!dish) return;
  const cook = activeCook(h);
  const toBuy = toBuyFor(data, plan.dish_id, await openShoppingItems(db, h.id));
  const lang = asLang(h.language);
  for (const u of recipients) {
    const result = await sendOnce(db, wa, {
      key: `family:${h.id}:${date}:${u.id}`,
      householdId: h.id,
      audience: "family",
      outgoing: {
        kind: "template",
        message: familyMessage({
          to: e164(u.phone),
          lang,
          plan,
          dish,
          cook: cook ? { name: cook.name, sendMinutes: cookSendMinutes(cook) } : null,
          toBuy,
          headerImageUrl: process.env.WHATSAPP_HEADER_IMAGE_URL || undefined,
        }),
      },
    });
    if (result === "sent") r.familySent++;
    if (result === "failed") r.failed++;
  }
}

function activeCook(h: HouseholdRow) {
  return h.cooks.find((c) => c.meals.includes("dinner") && !c.opted_out_at) ?? null;
}

export async function sendCookMenu(
  db: SupabaseClient,
  wa: WhatsAppProvider,
  args: { householdId: string; cook: HouseholdRow["cooks"][number]; data: PlanData; plan: PlanRow; update?: boolean; key: string },
) {
  const dish = args.data.dishes.find((d) => d.id === args.plan.dish_id);
  if (!dish) return "failed" as const;
  const result = await sendOnce(db, wa, {
    key: args.key,
    householdId: args.householdId,
    audience: "cook",
    outgoing: {
      kind: "template",
      message: cookMessage({
        to: args.cook.whatsapp_phone,
        lang: asLang(args.cook.language),
        cookName: args.cook.name,
        plan: args.plan,
        dish,
        members: args.data.members,
        update: args.update,
      }),
    },
  });
  if (result === "sent" && !args.update) {
    await db.from("plans").update({ cook_message_sent_at: new Date().toISOString() }).eq("id", args.plan.id);
  }
  return result;
}

async function sendCook(db: SupabaseClient, wa: WhatsAppProvider, h: HouseholdRow, data: PlanData, now: Date, r: TickReport) {
  const cook = activeCook(h);
  if (!cook) return;
  const due = cookMessageDue(localClock(h.timezone, now), cook);
  if (!due.due) return;
  const plan = await planFor(db, h.id, due.planDate);
  if (!plan || plan.status === "skipped" || plan.cook_message_sent_at) return;
  const result = await sendCookMenu(db, wa, { householdId: h.id, cook, data, plan, key: `cook:${h.id}:${due.planDate}` });
  if (result === "sent") r.cookSent++;
  if (result === "failed") r.failed++;
}

// Supabase stores auth phones without the "+".
export function e164(phone: string): string {
  return `+${phone.replace(/\D/g, "")}`;
}

export async function runTick(db: SupabaseClient, wa: WhatsAppProvider, now = new Date()): Promise<TickReport> {
  const r: TickReport = { households: 0, locked: 0, familySent: 0, cookSent: 0, failed: 0, errors: [] };
  const { data: households, error } = await db
    .from("households")
    .select(
      "id, name, timezone, family_message_time, lock_time, language, app_users(id, phone, whatsapp_opt_in_at), cooks(id, name, whatsapp_phone, language, meals, arrival_time, lead_minutes, days_off, consent_given_at, opted_out_at)",
    );
  if (error) throw error;

  for (const h of (households ?? []) as HouseholdRow[]) {
    try {
      const data = await loadPlanData(db, h.id);
      if (!data || data.members.length === 0) continue; // not set up yet
      r.households++;
      const clock = localClock(h.timezone, now);
      // Lock first, so the cook's message goes out for a confirmed plan.
      r.locked += await lockPlans(db, data, datesToLock(clock, h));
      const family = familyMessageDue(clock, h);
      if (family.due) await sendFamily(db, wa, h, data, family.planDate, r);
      await sendCook(db, wa, h, data, now, r);
    } catch (err) {
      const msg = err instanceof Error ? err.message : JSON.stringify(err);
      console.error(`tick failed for household ${h.id}`, msg);
      r.errors.push(`${h.id}: ${msg}`);
    }
  }
  return r;
}
